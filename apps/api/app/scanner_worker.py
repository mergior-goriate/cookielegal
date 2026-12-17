import json
import logging
import subprocess
import sys
import time
import uuid
from datetime import timedelta

from sqlalchemy import select, update
from sqlalchemy.exc import SQLAlchemyError

from app.db import SessionLocal
from app.models import Scan, ScanFinding, ScanPage, Site, utc_now

logger = logging.getLogger("cookielegal.scanner")


def claim() -> tuple[uuid.UUID, str] | None:
    now = utc_now()
    with SessionLocal.begin() as db:
        db.execute(update(Scan).where(
            Scan.status == "running", Scan.started_at < now - timedelta(minutes=5),
        ).values(status="failed", completed_at=now))
        task = db.execute(
            select(Scan, Site.canonical_domain).join(Site, Site.id == Scan.site_id)
            .where(Scan.status == "queued", Site.is_verified.is_(True))
            .order_by(Scan.created_at, Scan.id).limit(1).with_for_update(skip_locked=True, of=Scan)
        ).first()
        if task is None:
            return None
        scan, host = task
        scan.status = "running"
        scan.started_at = now
        return scan.id, host


def finish(scan_id: uuid.UUID, result: dict | None) -> None:
    with SessionLocal.begin() as db:
        scan = db.scalar(select(Scan).where(Scan.id == scan_id).with_for_update())
        if scan is None or scan.status != "running":
            return
        if result is not None:
            db.add_all(ScanPage(scan_id=scan.id, **page) for page in result["pages"])
            db.add_all(ScanFinding(scan_id=scan.id, **finding) for finding in result["findings"])
        scan.status = "completed" if result is not None else "failed"
        scan.completed_at = utc_now()


def run() -> None:
    while True:
        try:
            task = claim()
            if task is None:
                time.sleep(2)
                continue
            scan_id, host = task
            try:
                process = subprocess.run(
                    [sys.executable, "-m", "app.scan_capture", host],
                    capture_output=True, check=True, timeout=60, env={"LANG": "C.UTF-8"},
                )
                result = json.loads(process.stdout)
            except (subprocess.SubprocessError, OSError, ValueError):
                logger.warning("Cookie inventory scan %s did not complete", scan_id)
                result = None
            finish(scan_id, result)
        except SQLAlchemyError:
            logger.warning("Scanner database is unavailable")
            time.sleep(5)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    run()

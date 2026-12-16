# Segurança e privacidade — controlos obrigatórios

1. Threat model formal antes de disponibilizar scanner público.
2. Segredos fora do repositório; gestão e rotação de chaves.
3. TLS em trânsito; cifragem de backups e volumes sensíveis.
4. Argon2id para palavras-passe; MFA para contas privilegiadas.
5. CSRF, XSS, CSP, CORS restritivo, rate limiting e validação de entrada.
6. RBAC e isolamento tenant-aware testado.
7. Logs sem tokens, cookies, endereços completos ou conteúdo desnecessário.
8. Minimização e prazos configuráveis para consent receipts, eventos e scans.
9. Processo de acesso, exportação, rectificação e apagamento de dados.
10. Plano de resposta a incidentes, backups e recuperação testada.
11. Scanner em sandbox, com egress controlado e mitigação SSRF.
12. Revisão independente antes de produção.

A aplicação de RGPD depende do papel de cada parte, da localização, dos titulares, dos tratamentos e das leis aplicáveis. A documentação jurídica deve ser validada para cada mercado.

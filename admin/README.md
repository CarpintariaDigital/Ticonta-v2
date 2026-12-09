# Painel Web Admin — TiConta Licenças (`admin/`)

Painel PWA mobile-first em português simples para gerir clientes, instalações, licenças `TIC2`, catálogo de preços, pagamentos (com exportação CSV), pedidos de módulos e auditoria.

## Como funciona
- Este projecto é **separado do `frontend/`** dos clientes.
- O script `admin/build.mjs` compila os ficheiros estáticos para `ticonta-api/painel/`, que são servidos pelo mesmo Worker (`ticonta-api`) no endereço `https://licencas.carpintariadigital.com`, protegido pelo Cloudflare Access.

## Como compilar localmente
```bash
node admin/build.mjs
```

## Ecrãs disponíveis
1. **Início:** Licenças a expirar nos próximos 30 dias, pedidos pendentes, instalações por associar e receita do mês.
2. **Clientes:** Criar cliente (código aleatório `CL-XXXXXXXXXX`), pesquisar e abrir ficha completa.
3. **Licenças:** Emitir (paga ou teste), calcular total em MZN antes de confirmar, renovar, revogar, copiar licença e enviar por WhatsApp.
4. **Módulos e Preços:** Editar preço mensal em MZN e activar/desactivar módulos.
5. **Pagamentos:** Registar (M-Pesa, e-Mola, dinheiro, banco) e exportar CSV.
6. **Pedidos:** Aprovar ou rejeitar pedidos enviados pelas apps dos clientes.
7. **Actividade:** Histórico completo de auditoria (`audit_log`).

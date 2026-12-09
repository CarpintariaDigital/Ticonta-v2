-- Migração 0002: Catálogo inicial de módulos opcionais (preços em centavos de MZN)
INSERT OR IGNORE INTO modules_catalog (module_id, name, description, price_month_cents, active, updated_at) VALUES
  ('quotes', 'Cotações & Proformas', 'Emissão de orçamentos, proformas e conversão rápida em venda.', 50000, 1, '2026-12-09T00:00:00.000Z'),
  ('inventory', 'Stock & Inventário', 'Controlo de armazém, entradas, saídas e alertas de stock mínimo.', 75000, 1, '2026-12-09T00:00:00.000Z'),
  ('suppliers', 'Fornecedores & Compras', 'Registo de fornecedores, contas a pagar e faturas de compra.', 75000, 1, '2026-12-09T00:00:00.000Z'),
  ('informal_sales', 'Vendas Informais & Fiado', 'Caderno digital de fiado, pagamentos parciais e cobrança por WhatsApp.', 50000, 1, '2026-12-09T00:00:00.000Z'),
  ('crm', 'CRM & Clientes', 'Base de clientes, histórico de contactos e oportunidades comerciais.', 50000, 1, '2026-12-09T00:00:00.000Z'),
  ('restaurant', 'Restaurante & Cozinha KDS', 'Mapa de mesas, comandas e ecrã de cozinha em tempo real.', 100000, 1, '2026-12-09T00:00:00.000Z'),
  ('auto_services', 'Oficina Auto & OS', 'Fichas de viaturas, checklists de entrada e ordens de serviço.', 90000, 1, '2026-12-09T00:00:00.000Z'),
  ('takeaway', 'Takeaway & Entregas', 'Gestão de pedidos para levar, balcão e despacho por estafeta.', 80000, 1, '2026-12-09T00:00:00.000Z'),
  ('manufacturing', 'Produção & Fabrico', 'Ordens de fabrico, fichas técnicas e apuramento de custo unitário.', 120000, 1, '2026-12-09T00:00:00.000Z'),
  ('poultry', 'Avicultura & Agropecuária', 'Gestão de lotes, produção de ovos, ração e taxa de mortalidade.', 90000, 1, '2026-12-09T00:00:00.000Z'),
  ('projects', 'Projetos & Obras', 'Orçamentação por obra, tarefas, despesas e acompanhamento de execução.', 100000, 1, '2026-12-09T00:00:00.000Z'),
  ('accounting', 'Contabilidade PGC-NIRF', 'Plano geral de contas PGC-NIRF Moçambique, diário, balancete e IVA.', 120000, 1, '2026-12-09T00:00:00.000Z'),
  ('hr', 'RH & Folha de Salários', 'Colaboradores, assiduidade, INSS, IRPS e processamento salarial.', 110000, 1, '2026-12-09T00:00:00.000Z'),
  ('xitique', 'Xitique Digital', 'Grupos rotativos de poupança comunitária, rondas e entregas.', 60000, 1, '2026-12-09T00:00:00.000Z'),
  ('savings', 'Poupança Comunitária (PCR)', 'Associações de poupança e crédito com depósitos e empréstimos.', 60000, 1, '2026-12-09T00:00:00.000Z');

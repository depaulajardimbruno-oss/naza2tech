-- =====================================================================
-- Papel global SECRETARIA.
-- Fica numa migration própria porque um valor novo de enum só pode ser
-- usado (em funções e policies) depois do COMMIT que o criou.
-- Quem é Secretaria cuida da agenda da igreja e pede apoio aos ministérios;
-- continua podendo servir e liderar ministérios como qualquer membro.
-- =====================================================================

alter type public.global_role add value if not exists 'secretaria';

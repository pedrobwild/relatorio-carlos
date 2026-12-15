-- =====================================================================
-- Suprimentos enxerga e lança compras em todas as obras
-- =====================================================================
-- Compras, anexos de compra e materiais da semana exigem
-- has_project_access(), que para quem não é admin depende de estar em
-- project_members. Obra nova só ganha os admins (e o responsável) como
-- membros, então quem tem só o papel `suprimentos` ficava restrito às
-- obras que ele mesmo criou — e não conseguia subir os materiais das
-- demais, apesar de a matriz de permissões liberar "purchases:create".
--
-- Agora quem tem o papel `suprimentos` vira membro (viewer) de toda obra:
--   1. ao criar uma obra;
--   2. ao receber o papel;
--   3. retroativamente, para as obras e pessoas que já existem.
--
-- `viewer` basta para compras (as regras usam has_project_access) e não
-- dá poder de editar a obra nem de gerenciar membros (can_manage_project
-- exige owner/engineer). Idempotente. Não remove nem rebaixa nenhum
-- vínculo existente.
-- =====================================================================

-- 1) Obra nova: suprimentos entra como membro ---------------------------
CREATE OR REPLACE FUNCTION public.ensure_suprimentos_members_on_project()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.project_members (project_id, user_id, role)
  SELECT NEW.id, ur.user_id, 'viewer'
  FROM public.user_roles ur
  WHERE ur.role = 'suprimentos'
  ON CONFLICT (project_id, user_id) DO NOTHING;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_suprimentos_members_on_project() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_projects_suprimentos_members ON public.projects;
CREATE TRIGGER trg_projects_suprimentos_members
  AFTER INSERT ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.ensure_suprimentos_members_on_project();

-- 2) Pessoa que recebe o papel: entra em todas as obras ----------------
CREATE OR REPLACE FUNCTION public.ensure_suprimentos_member_of_all_projects()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role = 'suprimentos' THEN
    INSERT INTO public.project_members (project_id, user_id, role)
    SELECT p.id, NEW.user_id, 'viewer'
    FROM public.projects p
    WHERE p.deleted_at IS NULL
    ON CONFLICT (project_id, user_id) DO NOTHING;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_suprimentos_member_of_all_projects() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_user_roles_suprimentos_members ON public.user_roles;
CREATE TRIGGER trg_user_roles_suprimentos_members
  AFTER INSERT OR UPDATE OF role ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.ensure_suprimentos_member_of_all_projects();

-- 3) Quem já tem o papel, nas obras que já existem ---------------------
INSERT INTO public.project_members (project_id, user_id, role)
SELECT p.id, ur.user_id, 'viewer'
FROM public.projects p
CROSS JOIN public.user_roles ur
WHERE ur.role = 'suprimentos'
  AND p.deleted_at IS NULL
ON CONFLICT (project_id, user_id) DO NOTHING;

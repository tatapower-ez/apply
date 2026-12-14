CREATE TYPE public.app_role AS ENUM ('admin');
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own roles readable" ON public.user_roles FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
ALTER TABLE public.applications ADD COLUMN confirmed_by uuid REFERENCES auth.users(id);
CREATE INDEX applications_confirmed_by_idx ON public.applications(confirmed_by);
CREATE INDEX applications_status_created_idx ON public.applications(status, created_at desc);
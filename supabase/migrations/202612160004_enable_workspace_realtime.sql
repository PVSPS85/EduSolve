-- Enable Supabase Realtime for workspace membership & workspace updates (RLS-enforced)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'project_members'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.project_members;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'project_workspaces'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.project_workspaces;
    END IF;
  END IF;
END $$;

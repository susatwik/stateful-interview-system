CREATE TABLE public.ai_responses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  resume_hash TEXT NOT NULL,
  resume_updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  version INTEGER NOT NULL DEFAULT 1,
  role TEXT NOT NULL,
  category TEXT NOT NULL,
  focus_mode TEXT NOT NULL,
  session_id TEXT,
  prompt TEXT NOT NULL,
  response JSONB,
  confidence INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  low_reliability BOOLEAN NOT NULL DEFAULT false,
  latency_ms INTEGER,
  tokens_used INTEGER,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_responses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own ai responses"
ON public.ai_responses
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own ai responses"
ON public.ai_responses
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE INDEX ai_responses_user_resume_category_idx
ON public.ai_responses (user_id, resume_hash, resume_updated_at, version, role, category, focus_mode, created_at DESC);

CREATE INDEX ai_responses_status_created_idx
ON public.ai_responses (status, created_at DESC);

CREATE INDEX ai_responses_user_session_created_idx
ON public.ai_responses (user_id, session_id, created_at DESC);

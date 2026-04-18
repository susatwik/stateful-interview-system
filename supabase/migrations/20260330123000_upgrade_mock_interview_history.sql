ALTER TABLE public.interview_history
ADD COLUMN IF NOT EXISTS session_id TEXT,
ADD COLUMN IF NOT EXISTS verdict TEXT,
ADD COLUMN IF NOT EXISTS signals JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS total_turns INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS requests_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS ai_model TEXT,
ADD COLUMN IF NOT EXISTS ai_tokens_input INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS ai_tokens_output INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS estimated_ai_cost_usd NUMERIC(10, 6) DEFAULT 0,
ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP WITH TIME ZONE;

CREATE UNIQUE INDEX IF NOT EXISTS interview_history_session_id_idx
ON public.interview_history (session_id)
WHERE session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS interview_history_user_created_desc_idx
ON public.interview_history (user_id, created_at DESC);


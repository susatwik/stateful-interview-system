CREATE TABLE IF NOT EXISTS public.product_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  event TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.product_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own product events" ON public.product_events;
CREATE POLICY "Users can view their own product events"
ON public.product_events
FOR SELECT
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own product events" ON public.product_events;
CREATE POLICY "Users can insert their own product events"
ON public.product_events
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS product_events_user_event_created_idx
ON public.product_events (user_id, event, created_at DESC);

CREATE INDEX IF NOT EXISTS product_events_event_created_idx
ON public.product_events (event, created_at DESC);

CREATE TABLE IF NOT EXISTS public.product_errors (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  route TEXT NOT NULL,
  error_type TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.product_errors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own product errors" ON public.product_errors;
CREATE POLICY "Users can view their own product errors"
ON public.product_errors
FOR SELECT
USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS product_errors_route_created_idx
ON public.product_errors (route, created_at DESC);

CREATE INDEX IF NOT EXISTS product_errors_user_created_idx
ON public.product_errors (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.product_feedback (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  interview_id UUID REFERENCES public.interview_history(id) ON DELETE CASCADE,
  helpful BOOLEAN NOT NULL,
  feedback_text TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.product_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own product feedback" ON public.product_feedback;
CREATE POLICY "Users can view their own product feedback"
ON public.product_feedback
FOR SELECT
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own product feedback" ON public.product_feedback;
CREATE POLICY "Users can insert their own product feedback"
ON public.product_feedback
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS product_feedback_interview_created_idx
ON public.product_feedback (interview_id, created_at DESC);


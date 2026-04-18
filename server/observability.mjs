const mockInterviewMetrics = {
  totalRequests: 0,
  totalFailures: 0,
  aiFailures: 0,
  rateLimitTriggers: 0,
  totalLatencyMs: 0,
};

export function recordMockInterviewRequest(latencyMs, { failed = false, aiFailed = false, rateLimited = false } = {}) {
  mockInterviewMetrics.totalRequests += 1;
  mockInterviewMetrics.totalLatencyMs += Math.max(0, Number(latencyMs) || 0);
  if (failed) mockInterviewMetrics.totalFailures += 1;
  if (aiFailed) mockInterviewMetrics.aiFailures += 1;
  if (rateLimited) mockInterviewMetrics.rateLimitTriggers += 1;
}

export function getMockInterviewMetrics() {
  const avgLatencyMs = mockInterviewMetrics.totalRequests
    ? Math.round(mockInterviewMetrics.totalLatencyMs / mockInterviewMetrics.totalRequests)
    : 0;

  return {
    ...mockInterviewMetrics,
    avgLatencyMs,
    aiFailureRate: mockInterviewMetrics.totalRequests
      ? Number((mockInterviewMetrics.aiFailures / mockInterviewMetrics.totalRequests).toFixed(3))
      : 0,
  };
}


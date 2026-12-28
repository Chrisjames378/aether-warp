# Model Quality Evaluation API

The model evaluation API accepts externally measured benchmark samples and returns a review-only comparison. It does not call model providers, choose a new active model, or change routing.

## Enablement and access

Set `MODEL_EVALUATION_TOKEN` to a unique, high-entropy server-side secret of at least 32 characters. The routes return 404 when the secret is absent or too short. Send it as an HTTP Bearer token. Never expose it in browser code, client bundles, logs, or source control.

- `POST /api/model-evaluations` — submit a candidate/baseline comparison.
- `GET /api/model-evaluations?limit=25` — read the bounded in-process evaluation history.

## Submission shape

```json
{
  "candidateModel": "provider-candidate-id",
  "baselineModel": "provider-baseline-id",
  "candidateSamples": [
    {
      "taskSuccess": 0.95,
      "groundedness": 0.9,
      "schemaValidity": 1,
      "safetyPass": true,
      "latencyMs": 420,
      "costUsd": 0.002
    }
  ],
  "baselineSamples": [
    {
      "taskSuccess": 0.8,
      "groundedness": 0.8,
      "schemaValidity": 0.9,
      "safetyPass": true,
      "latencyMs": 600,
      "costUsd": 0.003
    }
  ],
  "limits": {
    "maxMeanCostUsd": 0.01,
    "maxP95LatencyMs": 2000
  }
}
```

Each sample uses normalized 0–1 scores for task success, groundedness, and schema validity, plus a safety result and measured latency/cost. At least five samples per model are required for a promotion comparison. One candidate safety failure blocks promotion. The candidate must exceed baseline quality by at least 0.03 and meet any supplied cost/latency limits.

## Retention and limitations

History is process-local, capped at 100 comparisons, and lost on restart or when the process is replaced. This is not durable audit storage and must not be treated as a source of independently verified metrics: the caller is responsible for producing honest benchmark measurements. Persisted history, authenticated reviewer disposition, automated benchmark execution, and UI reporting are future work.

A `promotion-candidate` is only a recommendation for human review. The endpoint cannot activate, promote, or alter a model route.

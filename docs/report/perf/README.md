# Performance measurements (NFR-07, 09, 10, 24)

Scripts behind section 2.5 of [test-evidence.md](../test-evidence.md).

**Load test (`load.js`, k6).** Start the API test server (`node backend/api/scripts/e2e-server.js`: in-memory MongoDB, demo accounts, relaxed rate limits). Start a web build made with `NEXT_PUBLIC_API_MODE=http NEXT_PUBLIC_API_BASE_URL=/api/v1`, using `API_ORIGIN=http://localhost:4000 npm start -- -p 3100`. Then run:

```
k6 run --summary-export summary.json docs/report/perf/load.js
```

or with Docker: `docker run --rm --network host -v "$PWD/docs/report/perf:/scripts" grafana/k6 run /scripts/load.js`. Set `BASE` to target another address. Each run publishes its own course first. The final line `CONSISTENCY stored=… duplicates=…` counts the comments returned by the API, which returns at most 300 newest per lesson. For runs posting more than that, count them in the database.

**AI response time (`aitime.mjs`).** Run it in the API's Docker image with `GEMINI_API_KEY` set, and the API's code and node_modules at `/app` (the paths at the top of the script). It starts its own in-memory database, publishes a course and asks 20 questions, 7 seconds apart, to stay within the free AI tier. Each run uses about 20 AI requests.

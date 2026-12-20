# SeatSutra AI — AWS Deployment Guide

This directory contains the reproducible **AWS SAM** infrastructure definition, **Step Functions ASL** state machine, and four **Python 3.12** Lambda handlers implementing the exact same deterministic seating pipeline exposed by the app's Express backend (`/api/solve`).

## Architecture

```
React + Three.js Frontend (AWS Amplify Hosting)
        │
        ▼
Amazon API Gateway (HTTP API)
        │
        ▼
AWS Step Functions (Express Workflow)
  1. ValidateGuests   → Python 3.12 Lambda
  2. CheckConstraints → Python 3.12 Lambda
  3. OptimizeSeating  → Python 3.12 Lambda
  4. GenerateSummary  → Python 3.12 Lambda → DynamoDB + CloudWatch Logs
```

## Deploy via AWS SAM

```bash
cd aws
sam build
sam deploy --guided
```

Copy the `ApiEndpoint` stack output and configure it in your runtime environment:

```bash
AWS_API_GATEWAY_URL="https://<api-id>.execute-api.<region>.amazonaws.com"
AWS_REGION="<region>"
```

When `AWS_API_GATEWAY_URL` is unset, SeatSutra AI runs the identical deterministic 4-stage solver inside the Node/Express server (`server.ts`) and clearly displays **Local Demo Engine (AWS SAM Ready)** in the UI.

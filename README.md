# Dent ERP

Multi-tenant SaaS ERP for Egyptian Dental Laboratories.

## Documentation
- [Brand Identity & Design System](./DESIGN.md)
- [Product Requirements Document (PRD) & Schema](./docs/prd.md)
- [Modular Implementation Plan](./docs/plan.md)

## Quick Start (Development)
1. **Backend API (`.NET 10`):**
   ```powershell
   dotnet build
   dotnet test
   dotnet run --project src/DentERP.Api
   ```
   - API Base: `http://localhost:5280`
   - Health Check: `http://localhost:5280/health`
   - OpenAPI Spec: `http://localhost:5280/openapi/v1.json`
   - Scalar API Explorer: `http://localhost:5280/scalar`

2. **Web Frontend (`React 19 + Vite`):**
   ```powershell
   cd clients/web
   npm.cmd install
   npm.cmd run dev
   ```
   - Web App: `http://localhost:5173`
   - Regenerate typed API schema: `npm.cmd run gen:api`

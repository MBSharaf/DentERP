/**
 * Auto-generated OpenAPI schema stub — refreshed via `npm.cmd run gen:api`
 * against http://localhost:5280/openapi/v1.json on every API change.
 */
export interface paths {
  '/api/v1/system/info': {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get: {
      parameters: {
        query?: never
        header?: never
        path?: never
        cookie?: never
      }
      requestBody?: never
      responses: {
        200: {
          headers: {
            [name: string]: unknown
          }
          content: {
            'application/json': components['schemas']['SystemInfoDto']
          }
        }
      }
    }
  }
}

export interface components {
  schemas: {
    SystemInfoDto: {
      product: string
      version: string
      environment: string
      databaseStatus: string
      utcNow: string
    }
  }
}

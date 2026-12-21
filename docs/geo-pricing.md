# Plan prices by country (Geo-IP pricing)

Subscription plans can have a different price, in a different currency, per country.
The visitor's country only changes the prices **shown** on the landing page.
**Checkout always prices by the lab's registered country** (`Laboratories.CountryCode`, `EG` by default),
so a VPN or a forged header can never lower what a lab pays.

## How a visitor's country is found

`UserLocationMiddleware` runs on `/api/v1/pricing/*` only, after `UseForwardedHeaders`, and takes the first of:

1. `CF-IPCountry` (Cloudflare or another CDN), when `GeoIp:TrustCdnCountryHeader` is true.
2. `X-Test-Country`, **in Development only**.
3. A Geo-IP lookup of the client IP, cached per IP for `GeoIp:CacheHours` (off while `GeoIp:LookupUrlTemplate` is empty).
4. `DEFAULT`.

`XX` (unknown) and `T1` (Tor) from Cloudflare count as unknown.

## Prices

Table `PlanPrices`: `PlanCode`, `CountryCode` (`EG`, `SA`… or `DEFAULT`), `Currency`, `Amount`, `IsActive`,
unique on `(PlanCode, CountryCode)`. A country with no active row gets the `DEFAULT` row.
The migration seeds `DEFAULT` rows with today's EGP catalog prices.

The price table is cached in memory for 10 minutes and dropped as soon as the platform admin saves a price.

| Endpoint | Who | What |
|---|---|---|
| `GET /api/v1/pricing/plans` | anyone | Plans priced for the visitor, with `detectedCountry` and `detectionSource` |
| `GET /api/v1/platform/plan-prices` | PlatformAdmin | Every stored price row |
| `PUT /api/v1/platform/plan-prices` | PlatformAdmin | Add or change one row (`DEFAULT` can change but not be switched off) |

Payments go through InstaPay and Egyptian wallets, so checkout accepts only EGP prices. A lab whose
country is priced in another currency gets a clear error until another payment channel exists.

## Settings (`appsettings.json` → `GeoIp`)

| Key | Default | Meaning |
|---|---|---|
| `LookupUrlTemplate` | empty (off) | A URL with `{ip}` that answers with a two-letter code as plain text, e.g. `https://ipapi.co/{ip}/country/`. The visitor's IP is sent to that service. |
| `TrustCdnCountryHeader` | `true` | Use `CF-IPCountry` when present |
| `TimeoutMs` | `1500` | Lookup timeout; on timeout the visitor gets `DEFAULT` |
| `CacheHours` | `12` | How long one IP's answer is kept |

## Try it locally with different countries

Run the API (`dotnet run --project src/Denttag.Api`, Development), then:

```powershell
# No header: DEFAULT prices
curl.exe http://localhost:5280/api/v1/pricing/plans

# Pretend to be in Saudi Arabia (Development only)
curl.exe -H "X-Test-Country: SA" http://localhost:5280/api/v1/pricing/plans

# As if Cloudflare said Egypt
curl.exe -H "CF-IPCountry: EG" http://localhost:5280/api/v1/pricing/plans
```

To give Saudi Arabia its own price, sign in as the platform admin and call
`PUT /api/v1/platform/plan-prices` with `{ "planCode": "ANNUAL", "countryCode": "SA", "currency": "SAR", "amount": 2250 }`
(or use Scalar at `/scalar`). The next `X-Test-Country: SA` request shows it at once.

The landing page's pricing section (`clients/web/src/features/pricing`) reads the same endpoint.
The page prerendered for search engines keeps its static EGP prices.

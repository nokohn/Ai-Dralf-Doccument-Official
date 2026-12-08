# LHSE Smart Office Integration Specification (V3.0)

## 1. Purpose
This document specifies the server-to-server integration contract between **LHSE Smart Document AI V3.0** and external Lao PDR e-Office, ERP, or Certificate Authority (PKI) systems.

## 2. Typed Adapter Contract (`src/integrations/smartOffice.ts`)
- `SmartOfficeConnectorId`: `'lao_gov_eoffice' | 'lhse_erp_webhook' | 'external_pki_ca'`
- `SmartOfficeSyncPayload`: Bound strictly to issued `ImmutableDocumentSnapshot` fields (`registryCode`, `snapshotId`, `signatureHash`, `signingKeyId`, `qrVerifyToken`) so mutable draft edits never leak into external registries.
- `UnconfiguredSmartOfficeAdapter`: Default runtime adapter returning `{ configured: false, dispatched: false }` until a dedicated server-side HTTPS gateway is provisioned.

## 3. Recommended Production Topology
1. **Outbound Dispatch (`/api/integrations/smart-office` — future server route)**:
   - Triggered only after `POST /api/documents/:id/issue` commits an `issued` immutable snapshot.
   - Sign outbound webhook payloads with an integration-specific HMAC header (`X-LHSE-Webhook-Signature`).
   - Enforce an explicit SSRF allowlist on target government / ERP HTTPS hostnames.
2. **External Qualified PKI Digital Signatures**:
   - Current V3.0 proofs use `HMAC-SHA256-INTEGRITY-PROOF` for internal tamper detection.
   - To upgrade to legally binding X.509 / PAdES / PKI signatures under Lao PDR Electronic Transactions Law, route the frozen `ImmutableDocumentSnapshot.contentDigest` to an external accredited CA signing service (`external_pki_ca`) and store the returned CMS/PKCS#7 detached signature alongside the snapshot.

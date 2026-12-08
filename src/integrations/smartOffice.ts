import type { ImmutableDocumentSnapshot, OfficialDocument } from '../types/document';

export type SmartOfficeConnectorId = 'lao_gov_eoffice' | 'lhse_erp_webhook' | 'external_pki_ca';

export interface SmartOfficeSyncPayload {
  documentId: string;
  docNumber: string;
  registryCode: string;
  title: string;
  docType: OfficialDocument['docType'];
  department: string;
  issuedAt: string;
  qrVerifyToken: string;
  snapshotId?: string;
  signatureHash?: string;
  signingKeyId?: string;
}

export interface SmartOfficeDispatchResult {
  connectorId: SmartOfficeConnectorId;
  configured: boolean;
  dispatched: boolean;
  statusCode?: number;
  externalReferenceId?: string;
  message: string;
}

export interface SmartOfficeAdapter {
  readonly connectorId: SmartOfficeConnectorId;
  isConfigured(): boolean;
  buildDispatchPayload(
    doc: OfficialDocument,
    snapshot?: ImmutableDocumentSnapshot | null
  ): SmartOfficeSyncPayload;
  dispatchIssuedDocument(
    doc: OfficialDocument,
    snapshot?: ImmutableDocumentSnapshot | null
  ): Promise<SmartOfficeDispatchResult>;
}

/**
 * Default unconfigured integration adapter for Lao PDR Smart Office / Government e-Office gateways.
 * Never simulates external network success when an enterprise endpoint is not provisioned.
 */
export class UnconfiguredSmartOfficeAdapter implements SmartOfficeAdapter {
  constructor(
    public readonly connectorId: SmartOfficeConnectorId = 'lao_gov_eoffice',
    private readonly endpointUrl?: string
  ) {}

  isConfigured(): boolean {
    return Boolean(this.endpointUrl && this.endpointUrl.startsWith('https://'));
  }

  buildDispatchPayload(
    doc: OfficialDocument,
    snapshot?: ImmutableDocumentSnapshot | null
  ): SmartOfficeSyncPayload {
    return {
      documentId: doc.id,
      docNumber: snapshot?.docNumber || doc.docNumber,
      registryCode: snapshot?.registryCode || doc.registryCode,
      title: snapshot?.title || doc.title,
      docType: doc.docType,
      department: snapshot?.department || doc.department,
      issuedAt: snapshot?.issuedAt || doc.issuedAt || '',
      qrVerifyToken: snapshot?.qrVerifyToken || doc.qrVerifyToken,
      snapshotId: snapshot?.id || doc.latestIssuedSnapshotId || doc.latestSignedSnapshotId,
      signatureHash: snapshot?.signatureHash || doc.signatureHash,
      signingKeyId: snapshot?.signingKeyId || doc.signingKeyId,
    };
  }

  async dispatchIssuedDocument(
    _doc: OfficialDocument,
    _snapshot?: ImmutableDocumentSnapshot | null
  ): Promise<SmartOfficeDispatchResult> {
    return {
      connectorId: this.connectorId,
      configured: false,
      dispatched: false,
      message:
        'Smart Office connector is not configured. Provision a server-side HTTPS gateway via /api/integrations/smart-office before dispatching.',
    };
  }
}

export const defaultSmartOfficeAdapter = new UnconfiguredSmartOfficeAdapter('lao_gov_eoffice');

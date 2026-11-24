/**
 * Chave Pública Ed25519 Oficial do TiConta ERP v2 (Carpintaria Digital)
 * Utilizada para verificação estrita e offline de licenças criptográficas no cliente.
 * 
 * Formato: Hexadecimal de 32 bytes (64 caracteres hex).
 * A chave privada NUNCA é colocada no repositório nem enviada ao cliente.
 */
export function getLicensePublicKeyHex(): string {
  return (
    process.env.NEXT_PUBLIC_LICENSE_PUBLIC_KEY ||
    '0000000000000000000000000000000000000000000000000000000000000000'
  );
}

export const LICENSE_PUBLIC_KEY_HEX = getLicensePublicKeyHex();

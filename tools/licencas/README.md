# Guia Oficial de Emissão e Gestão de Licenças — TiConta ERP v2
**Carpintaria Digital • Maputo, Moçambique**

Este diretório contém as ferramentas oficiais de autoridade emissora de licenças criptográficas assimétricas (**Ed25519**) para o TiConta ERP v2.

---

## 1. Como Funciona a Criptografia Assimétrica

O TiConta v2 utiliza o algoritmo **Ed25519** (o mesmo padrão criptográfico de alta segurança utilizado em OpenSSH, TLS e assinaturas blockchain):
- **Chave Privada (32 bytes):** Permanece **exclusivamente com o Ildino / Carpintaria Digital**, guardada FORA do repositório em `~/.config/ticonta/ed25519_private.key`. É utilizada exclusivamente para assinar as licenças dos clientes.
- **Chave Pública (32 bytes):** Fica embutida no código-fonte do frontend (`src/config/licensePublicKey.ts`). Permite que o TiConta instalado no navegador ou no telemóvel Android verifique matematicamente se a licença é autêntica e inalterada, **sem necessitar de ligação à internet**.

---

## 2. Como Gerar o Par de Chaves Oficial

No terminal da máquina de desenvolvimento da Carpintaria Digital:
```bash
node tools/licencas/gerar-chaves.mjs
```
O script:
1. Gera a chave privada e grava-a em `~/.config/ticonta/ed25519_private.key` com permissão estrita `600`.
2. Imprime a chave pública hexadecimal de 64 caracteres.
3. Copie a chave pública e cole-a em `frontend/src/config/licensePublicKey.ts`:
   ```typescript
   export const LICENSE_PUBLIC_KEY_HEX = 'a1b2c3...';
   ```

---

## 3. Como Emitir uma Licença para um Cliente

Para emitir uma licença oficial para uma empresa moçambicana:

```bash
node tools/licencas/emitir-licenca.mjs \
  --nuit 100482914 \
  --plano "Profissional" \
  --modulos "pos,restaurant,accounting" \
  --valido-ate 2027-12-31 \
  --dispositivos 3
```

Para plano completo com todos os módulos industriais autorizados:
```bash
node tools/licencas/emitir-licenca.mjs \
  --nuit 100482914 \
  --plano "Completo" \
  --modulos "*" \
  --valido-ate 2027-12-31 \
  --dispositivos 5
```

O comando imprimirá o token oficial no formato:
`TIC1.eyJudWl0IjoiMTAwNDgyOTE0Ii...`

Basta copiar essa linha inteira e enviá-la ao cliente por WhatsApp ou SMS. O cliente cola-a no ecrã de ativação do TiConta e os módulos desbloqueiam imediatamente.

---

## 4. O que Fazer com a Chave Privada (Boas Práticas de Segurança)

1. **Backup Físico Offline Obrigatório:**
   - Copie o ficheiro `~/.config/ticonta/ed25519_private.key` para uma pendrive segura ou armazenamento encriptado (ex.: KeePassXC).
   - Guarde a pendrive num local físico seguro.
2. **O que fazer se a chave privada se perder?**
   - Se a chave privada for perdida, será necessário gerar um novo par com `node tools/licencas/gerar-chaves.mjs` e atualizar a chave pública no `licensePublicKey.ts` na próxima versão da aplicação. Todas as licenças emitidas com a chave antiga continuarão a funcionar nos dispositivos antigos até que a app seja atualizada.
3. **NUNCA:**
   - Nunca comite a chave privada no Git.
   - Nunca coloque a chave privada em pastas públicas ou no código do frontend.

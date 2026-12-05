# Specifikace: P0 - Account Deletion Backend Implementation

## Přehled

Tato specifikace popisuje implementaci backend endpointu pro smazání uživatelského účtu. Frontend již má připravené UI v `src/routes/settings.tsx` (Danger Zone sekce s AlertDialog placeholderem), ale chybí backend implementace.

---

## 1. API Endpoint Definice

### Endpoint
```
DELETE /api/platform/users/:id
```

### Autentizace
- **Požadováno**: Cookie-based auth (access token v `Authorization: Bearer` header nebo v cookies)
- **Middleware**: `requireSelf` — ověřuje, že `requestUserId === userId` z parametru
- **Vývojové prostředí**: `requireSelf` vrací `true` automaticky (viz `isDevelopmentRuntime()`)

### Autorizace
- Uživatel může smazat **jen svůj vlastní účet** (`requireSelf`)
- Platform operátor (admin) může smazat jakýkoli účet přes `requirePlatformOperator` (pro budoucí použití)

---

## 2. Validace Vstupů

### Parametry
| Parametr | Typ | Popis |
|----------|-----|-------|
| `id` | string (path) | Uživatelské ID (formát: `user-xxxxxxxxxx`) |

### Validace v handleru
1. **Existuje uživatel?** — `users.getById(id)` → 404 pokud neexistuje
2. **Je uživatel aktivní?** — `user.status !== "deactivated"` → 409 pokud už deaktivovaný
3. **Ownership check** — `requireSelf(req, res, id)` → 403 pokud neautorizováno

---

## 3. Bezpečnostní Požadavky (2FA a Potvrzení)

### 2FA / Dvojité potvrzení
Pro ireverzibilní akci smazání účtu se vyžaduje **dvojité potvrzení**:

1. **Frontend**: Uživatel klikne "Delete account" → otevře se AlertDialog
2. **Frontend**: Uživatel musí zadat své heslo do potvrzovacího dialogu
3. **Backend**: Endpoint očekává v body:
   ```json
   {
     "password": "string",     // Povinné - heslo pro potvrzení identity
     "confirm": "DELETE"       // Povinné - explicitní potvrzení slovo "DELETE"
   }
   ```

### Validace hesla
- Ověření přes `AuthService.loginDurable(email, password, userId)` nebo novou metodu `verifyPasswordDurable(userId, password)`
- Pokud heslo nesedí → **401 Unauthorized** s chybou: `"Invalid password confirmation"`

---

## 4. Side Efekty (Kaskádové Smazání)

Po úspěšné validaci se provede **atomická transakce** (DurableBatch) smazáním těchto dat:

### 4.1 Uživatelský účet (UserRepository)
- **Soft delete**: Nastavit `user.status = "deactivated"` a `user.email = "deleted_<id>@deleted.local"` (pro unikátnost emailu v DB)
- **Alternativa (hard delete)**: `storage.delete("users", userId)` — **DOPORUČENO: Soft delete pro audit trail**

### 4.2 Autentizační data (AuthService)
- Všechny **session tokeny** uživatele → `DELETE` z `auth_sessions` collection
- Všechny **refresh credentials** uživatele → `DELETE` z `auth_refresh_credentials` collection
- **Auth credentials** (email + password hash) → `DELETE` z `auth_credentials` collection
- **Role** uživatele → `DELETE` z `auth_roles` collection

### 4.3 API Klíče (pokud existují)
- Všechny API klíče uživatele → kaskádové smazání (viz `custom-agents` endpoints)

### 4.4 Projekty a Data
- **Vlastní projekty**: Přepsat ownership na `system` nebo smazat (business decision)
- **Team membership**: Odebrat uživatele ze všech týmů
- **Generační historie**: Zachovat pro analytiku (anonymizovat `userId`)

### 4.5 Audit Log
Zapsat do audit logu (pokud existuje `ProductionAuditService` nebo podobný):
```typescript
{
  action: "account_deletion",
  userId: string,
  timestamp: number,
  reason: "user_requested",
  performedBy: "self" | "admin",
  ipAddress?: string,
  userAgent?: string
}
```

---

## 5. Response Body a Status Kódy

### Úspěch (200 OK)
```json
{
  "success": true,
  "data": {
    "deleted": true,
    "message": "Account has been permanently deleted"
  }
}
```

### Chyby

| Status | Kód | Popis |
|--------|-----|-------|
| **400** | `VALIDATION_ERROR` | Chybí `password` nebo `confirm !== "DELETE"` |
| **401** | `INVALID_PASSWORD` | Heslo nesedí |
| **403** | `ACCESS_DENIED` | Pokus o smazání cizího účtu |
| **404** | `USER_NOT_FOUND` | Uživatel neexistuje |
| **409** | `ALREADY_DEACTIVATED` | Účet už byl deaktivován |
| **503** | `STORAGE_UNAVAILABLE` | DurableStorageError (viz `handlePlatformMutationError`) |
| **500** | `PLATFORM_REQUEST_FAILED` | Neočekávaná chyba |

### Error Response Formát
```json
{
  "success": false,
  "error": "Human-readable error message",
  "code": "ERROR_CODE"
}
```

---

## 6. Error Handling

### Pattern: `handlePlatformMutationError`
```typescript
function handlePlatformMutationError(error: unknown, res: Response): void {
  if (error instanceof DurableStorageError) {
    res.status(503).json({
      success: false,
      error: "Durable storage is temporarily unavailable",
    });
    return;
  }
  console.error("[platform]", error);
  res.status(500).json({ success: false, error: "Platform request failed" });
}
```

### Speciální případy pro Account Deletion
1. **Partial failure** (některé smazání selže) → rollback přes `DurableStorageError` handling, vrátit 503
2. **Concurrent modification** → 409 Conflict s retry hintem
3. **Rate limiting** → Zvážit přidání rate limiteru (např. 1 request/hodina na účet)

---

## 7. Frontend Aktualizace (settings.tsx)

### Co je potřeba změnit v `src/routes/settings.tsx`:

#### 7.1 Rozšíření AlertDialog
```tsx
// Nový state
const [deletePassword, setDeletePassword] = useState("");
const [deleteConfirm, setDeleteConfirm] = useState("");
const [deleting, setDeleting] = useState(false);

// AlertDialogContent - přidat formulář
<AlertDialogContent>
  <AlertDialogHeader>
    <AlertDialogTitle>Delete your account?</AlertDialogTitle>
    <AlertDialogDescription>
      This action is irreversible. All your projects, API keys, and data will be
      permanently removed. Type "DELETE" and enter your password to confirm.
    </AlertDialogDescription>
  </AlertDialogHeader>
  
  <div className="space-y-4">
    <div>
      <Label htmlFor="confirm-delete">Type "DELETE" to confirm</Label>
      <Input
        id="confirm-delete"
        value={deleteConfirm}
        onChange={(e) => setDeleteConfirm(e.target.value)}
        placeholder="DELETE"
        className="mt-1"
      />
    </div>
    <div>
      <Label htmlFor="delete-password">Password</Label>
      <Input
        id="delete-password"
        type="password"
        value={deletePassword}
        onChange={(e) => setDeletePassword(e.target.value)}
        placeholder="Enter your password"
        className="mt-1"
      />
    </div>
  </div>

  <AlertDialogFooter>
    <AlertDialogCancel>Cancel</AlertDialogCancel>
    <AlertDialogAction
      onClick={handleDeleteAccount}
      disabled={deleting || deleteConfirm !== "DELETE" || !deletePassword}
    >
      {deleting ? "Deleting..." : "Delete my account"}
    </AlertDialogAction>
  </AlertDialogFooter>
</AlertDialogContent>
```

#### 7.2 Handler pro smazání
```typescript
const handleDeleteAccount = async () => {
  if (!user) return;
  setDeleting(true);
  try {
    await backendApi.users.deleteAccount(user.id, {
      password: deletePassword,
      confirm: deleteConfirm,
    });
    // Úspěch - odhlásit uživatele a přesměrovat na login
    await backendApi.auth.logout();
    navigate({ to: "/login", search: { deleted: "true" } });
    toast.success("Your account has been permanently deleted.");
  } catch (error) {
    if (error instanceof BackendApiError) {
      if (error.status === 401) {
        toast.error("Incorrect password. Please try again.");
      } else if (error.status === 400) {
        toast.error("Please type 'DELETE' and enter your password.");
      } else {
        toast.error(error.message);
      }
    } else {
      toast.error("Account deletion failed. Please try again.");
    }
  } finally {
    setDeleting(false);
    setDeletePassword("");
    setDeleteConfirm("");
    setConfirmDelete(false);
  }
};
```

#### 7.3 Nová metoda v `backendApi.users`
```typescript
// V backendApi.ts - users sekce
deleteAccount: (id: string, input: { password: string; confirm: string }) =>
  request(
    `/platform/users/${encodeURIComponent(id)}`,
    json("DELETE", input),
  ),
```

---

## 8. Implementační Kroky (Backend)

### 8.1 UserRepository - Přidat delete metodu
```typescript
// UserRepository.ts
async deleteUserDurable(userId: string): Promise<boolean> {
  const user = this.getById(userId);
  if (!user) return false;
  
  // Soft delete - zachovat pro audit
  const deactivated: User = {
    ...user,
    status: "deactivated",
    email: `deleted_${userId}@deleted.local`,
    displayName: "Deleted User",
  };
  await this.storage.setDurable(this.collection, userId, deactivated);
  return true;
}

// Nebo hard delete:
async deleteUserDurable(userId: string): Promise<boolean> {
  return this.storage.delete(this.collection, userId);
}
```

### 8.2 AuthService - Přidat metody pro čištění auth dat
```typescript
// AuthService.ts
async deleteUserAuthDataDurable(userId: string): Promise<void> {
  // Najít všechny sessions uživatele
  const sessions = this.storage.list<StoredAuthSession>(SESSIONS_COLLECTION)
    .filter(s => s.userId === userId);
  
  const mutations: DurableMutation[] = [];
  
  // Smazat sessions
  for (const session of sessions) {
    mutations.push({ operation: "delete", collection: SESSIONS_COLLECTION, id: session.token });
    if (this.isRefreshDigest(session.refreshTokenDigest)) {
      mutations.push({ operation: "delete", collection: REFRESH_CREDENTIALS_COLLECTION, id: session.refreshTokenDigest });
    }
  }
  
  // Smazat credentials (najít přes email - ale email se změní po soft delete)
  // Lepší: předat email před změnou
  // ...
  
  // Smazat role
  mutations.push({ operation: "delete", collection: ROLES_COLLECTION, id: userId });
  
  await this.storage.applyDurableBatch(mutations);
}

async verifyPasswordDurable(userId: string, password: string): Promise<boolean> {
  // Najít credentials přes userId (musíme iterovat nebo mít index)
  const allCreds = this.storage.list<StoredCredentials>(CREDENTIALS_COLLECTION);
  const creds = allCreds.find(c => c.userId === userId);
  if (!creds) return false;
  return bcrypt.compare(password, creds.passwordHash);
}
```

### 8.3 Platform Router - Přidat DELETE endpoint
```typescript
// platform.ts - v sekci Users
router.delete("/users/:id", async (req, res) => {
  if (!(await requireSelf(req, res, req.params.id))) return;
  
  const { password, confirm } = req.body ?? {};
  
  // Validace vstupu
  if (!password || typeof password !== "string") {
    res.status(400).json({ success: false, error: "Password required", code: "VALIDATION_ERROR" });
    return;
  }
  if (confirm !== "DELETE") {
    res.status(400).json({ success: false, error: 'Confirmation must be "DELETE"', code: "VALIDATION_ERROR" });
    return;
  }
  
  const userId = req.params.id;
  const user = users.getById(userId);
  if (!user) {
    res.status(404).json({ success: false, error: "User not found", code: "USER_NOT_FOUND" });
    return;
  }
  if (user.status === "deactivated") {
    res.status(409).json({ success: false, error: "Account already deactivated", code: "ALREADY_DEACTIVATED" });
    return;
  }
  
  // Ověřit heslo
  const passwordValid = await auth.verifyPasswordDurable(userId, password);
  if (!passwordValid) {
    res.status(401).json({ success: false, error: "Invalid password confirmation", code: "INVALID_PASSWORD" });
    return;
  }
  
  try {
    // Uložit email pro smazání credentials PŘED změnou
    const userEmail = user.email;
    
    // Atomická transakce
    await storage.applyDurableBatch([
      // 1. Soft delete uživatele
      {
        operation: "set",
        collection: "users",
        id: userId,
        data: { ...user, status: "deactivated", email: `deleted_${userId}@deleted.local` },
        requireExisting: true,
      },
      // 2. Smazat auth credentials
      {
        operation: "delete",
        collection: CREDENTIALS_COLLECTION,
        id: userEmail,
      },
      // 3. Smazat role
      {
        operation: "delete",
        collection: ROLES_COLLECTION,
        id: userId,
      },
    ]);
    
    // Smazat sessions a refresh tokens (může být v samostatné dávce)
    await auth.deleteUserAuthDataDurable(userId);
    
    // Audit log
    console.info("[audit] account_deletion", { userId, timestamp: Date.now(), reason: "user_requested" });
    
    res.json({ success: true, data: { deleted: true, message: "Account has been permanently deleted" } });
  } catch (error) {
    handlePlatformMutationError(error, res);
  }
});
```

---

## 9. Testovací Scénáře

### Unit Testy (UserRepository)
- `deleteUserDurable` - soft delete nastaví status na "deactivated"
- `deleteUserDurable` - vrátí false pro neexistujícího uživatele

### Unit Testy (AuthService)
- `verifyPasswordDurable` - vrátí true pro správné heslo
- `verifyPasswordDurable` - vrátí false pro špatné heslo
- `deleteUserAuthDataDurable` - smaže všechny sessions, refresh tokens, credentials, role

### Integration Testy (Platform Router)
- `DELETE /users/:id` - 401 bez autentizace
- `DELETE /users/:id` - 403 pro cizí účet
- `DELETE /users/:id` - 400 bez password/confirm
- `DELETE /users/:id` - 401 pro špatné heslo
- `DELETE /users/:id` - 404 pro neexistujícího uživatele
- `DELETE /users/:id` - 409 pro už deaktivovaný účet
- `DELETE /users/:id` - 200 úspěšné smazání + audit log

### E2E Testy (Frontend)
- Danger Zone → klik "Delete account" → AlertDialog se otevře
- AlertDialog → zadat "DELETE" + heslo → klik "Delete my account" → API volání
- Úspěch → logout + redirect na /login?deleted=true + toast success
- Chyba hesla → toast error "Incorrect password"
- Cancel → zavře dialog, neudělá nic

---

## 10. Bezpečnostní Poznámky

1. **Rate Limiting**: Přidat `accountDeletionRateLimiter` (1 request/hodina na účet)
2. **Logging**: Logovat všechny pokusy (úspěšné i neúspěšné) bez hesel
3. **GDPR**: Soft delete umožňuje recovery v rámci 30 dnů (business requirement)
4. **Cascade Delete**: Dokumentovat co se maže a co zůstává (projekty, analytics)
5. **Email Uniqueness**: Po soft delete email `deleted_<id>@deleted.local` uvolní původní email pro novou registraci

---

## 11. Přílohy

### A. Související Soubory
| Soubor | Role |
|--------|------|
| `Frontend/src/routes/settings.tsx` | Frontend UI (Danger Zone, AlertDialog) |
| `Frontend/src/services/backendApi.ts` | API klient (přidat `deleteAccount`) |
| `RobloxAIStudio2/server/src/routes/platform.ts` | Platform router (přidat DELETE endpoint) |
| `RobloxAIStudio2/server/src/platform/users/UserRepository.ts` | Data vrstva (přidat `deleteUserDurable`) |
| `RobloxAIStudio2/server/src/platform/auth/AuthService.ts` | Auth vrstva (přidat `verifyPasswordDurable`, `deleteUserAuthDataDurable`) |
| `RobloxAIStudio2/server/src/platform/users/UserTypes.ts` | Typy (AccountStatus už má "deactivated") |

### B. Existující Patterny pro Reference
- `router.patch("/users/:id", ...)` — update profilu s `requireSelf`
- `router.delete("/team/...", ...)` — team deletion pattern v `backendApi.team.deleteTeam`
- `handlePlatformMutationError` — error handling pattern
- `storage.applyDurableBatch` — transakční pattern

---

*Specifikace vytvořena na základě analýzy existujícího kódu. Pro implementaci kontaktovat backend tým.*
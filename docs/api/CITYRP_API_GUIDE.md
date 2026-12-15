# CityRP API Complete Guide (Agent Quick-Reference)

Everything needed to read, write, authenticate, and listen to live events on the CityRP API.

---

## 1. Your Credentials & Config (`.env`)

```env
# CityRP Official API Credentials
CITYRP_MINECRAFT_UUID=   # put your UUID in .env
CITYRP_APP_TOKEN=   # secret: put your real token in .env only, never here

# App / Discord Metadata
# App ID: 1572093847784128562
# Public Key: d07e86172d5214559f6b94b31e7aa38b5f523f478d0ca74294ca50a9e136881d

# Local Server & Sync Intervals
PORT=3002
SYNC_INTERVAL_MS=600000
PLAYER_POLL_INTERVAL_MS=120000
```

---

## 2. How to Call the API (Authentication)

### A. Calling as Yourself (Normal App Token `crp_...`)
All **CityCorp** (`https://api.cityrp.org/citycorp`) and **CityRealty** (`https://api.cityrp.org/cityrealty`) endpoints use **HTTP Basic Auth**:
- **Username:** `CITYRP_MINECRAFT_UUID` (from .env)
- **Password:** `CITYRP_APP_TOKEN` (`crp_...`)
- Normal `crp_...` tokens are **not** restricted by OAuth scopes — they act directly as your linked Minecraft account.

```js
const uuid = process.env.CITYRP_MINECRAFT_UUID;
const token = process.env.CITYRP_APP_TOKEN;
const authHeader = 'Basic ' + Buffer.from(`${uuid}:${token}`).toString('base64');

const res = await fetch('https://api.cityrp.org/citycorp/corp?corp_name=HoobieLoobie', {
  headers: {
    Authorization: authHeader,
    Accept: 'application/json',
    'User-Agent': 'CityZillow/1.0 (+http://localhost:3002)',
  },
});
console.log(res.status, await res.json());
```

### B. Writing / Modifying Data (`POST`, `PATCH`, `DELETE`)
Most write endpoints take **query parameters** (except `PATCH /corp/hq`, which sends `plot_id` as `application/x-www-form-urlencoded` form data, and `POST /auth/token`, which accepts form or JSON body).

```js
// Example: Post a corp advertisement ($500 in-game cost)
const url = 'https://api.cityrp.org/citycorp/corp/ad?corp_name=HippoAds&advert=' + encodeURIComponent('Your ad text here');
const res = await fetch(url, {
  method: 'POST',
  headers: { Authorization: authHeader, Accept: 'application/json' },
});
```

### C. Acting on Behalf of Another Player (Optional OAuth 2.0)
Only needed if another player authorizes your app:
1. Send player to: `https://dashboard.cityrp.org/authorize?app_id=YOUR_APP_ID&redirect_uri=YOUR_CALLBACK&scopes=corp.player.info.get,corp.info.get&state=RANDOM_STATE`
2. Exchange the returned `client_secret` code at `POST https://api.cityrp.org/auth/token` (`grant_type=authorization_code`, `client_secret`, `app_id`, `token`).
3. Call CityCorp/CityRealty with `Basic BASE64(player_minecraft_uuid:crpoa_...)`.

### D. Pagination
All list endpoints are **1-based** (`?page=1`). Most return 10 items per page (`/items/list` returns 200).

---

## 3. All REST Endpoints (90 Total)

### Auth API (`https://api.cityrp.org/auth`)

| Method | Path | What It Does | Key Parameters |
| --- | --- | --- | --- |
| `POST` | `/token` | Exchange authorisation code for an OAuth token | — |

### CityCorp — Corporations (`https://api.cityrp.org/citycorp`)

| Method | Path | What It Does | Key Parameters |
| --- | --- | --- | --- |
| `GET` | `/corp` | Get a single corporation | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) |
| `POST` | `/corp` | Create a new corporation | corp_name * (string): Name for the new corporation ; corp_type_id (string): Corp type ID (defaults to the server's default type). Use GET /corp/types/list for valid values. |
| `DELETE` | `/corp` | Disband (delete) a corporation | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) |
| `GET` | `/corp/list` | List corporations | page (integer): One-based page number. Values below 1 are clamped to page 1; values above the last page are clamped to the last page. Most lists contain 10 items per page. ; player_uuid (string($uuid)): Filter to corps this player belongs to. Use me to filter by yourself. |
| `POST` | `/corp/apply` | Apply to join a corporation | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) |
| `PATCH` | `/corp/description` | Update corp description | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; description * (string): New description text |
| `PATCH` | `/corp/discord` | Update corp Discord link | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; discord * (string): New Discord invite link |
| `PATCH` | `/corp/hq` | Set corp HQ plot | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) |
| `PATCH` | `/corp/pay` | Pay money into corp from your balance | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; amount * (number): Amount to deposit (must be > 0) |
| `PATCH` | `/corp/send` | Send corp money to a player | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; amount * (number): Amount to send ; recipient_id (string($uuid)): UUID of the recipient player ; recipient_name (string): Name of the recipient player (alternative to recipient_id) |
| `PATCH` | `/corp/b2b` | Send corp money to another corporation (B2B) | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; amount * (number): Amount to transfer ; recipient_id (integer): Numeric ID of the recipient corp ; recipient_name (string): Name of the recipient corp |
| `POST` | `/corp/ad` | Post a corp advertisement | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; advert * (string): Advertisement text |
| `PATCH` | `/corp/transfer-ownership` | Transfer corp ownership to another player | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; recipient_id (string($uuid)): UUID of the new owner ; recipient_name (string): Name of the new owner (alternative) |
| `GET` | `/corp/types/list` | List available corp types | page (integer): One-based page number. Values below 1 are clamped to page 1; values above the last page are clamped to the last page. Most lists contain 10 items per page. |

### CityCorp — Staff & Applicants

| Method | Path | What It Does | Key Parameters |
| --- | --- | --- | --- |
| `GET` | `/corp/staff` | Get a single staff member | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; staff_uuid * (string($uuid)): UUID of the staff member |
| `POST` | `/corp/staff` | Hire an applicant | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; applicant_uuid * (string($uuid)): UUID of the applicant to hire |
| `GET` | `/corp/staff/list` | List all staff members | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; page (integer): One-based page number. Values below 1 are clamped to page 1; values above the last page are clamped to the last page. Most lists contain 10 items per page. |
| `PATCH` | `/corp/staff/promote` | Promote a staff member to a position | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; staff_uuid * (string($uuid)): UUID of the staff member to promote ; position_id (integer): Target position ID ; position_name (string): Target position name (alternative to position_id) |
| `PATCH` | `/corp/staff/demote` | Demote a staff member | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; staff_uuid * (string($uuid)): position_id ; position_id (integer): position_name ; position_name (string): |
| `DELETE` | `/corp/staff/fire` | Fire (remove) a staff member | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; staff_uuid * (string($uuid)): UUID of the staff member to fire |
| `DELETE` | `/corp/staff/resign` | Resign from a corporation | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) |
| `GET` | `/corp/applicants` | Get a single applicant | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; applicant_uuid * (string($uuid)): UUID of the applicant |
| `DELETE` | `/corp/applicants` | Reject an applicant | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; applicant_uuid * (string($uuid)): reason ; reason (string): |
| `GET` | `/corp/applicants/list` | List applicants | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; page (integer): One-based page number. Values below 1 are clamped to page 1; values above the last page are clamped to the last page. Most lists contain 10 items per page. |

### CityCorp — Bank Accounts

| Method | Path | What It Does | Key Parameters |
| --- | --- | --- | --- |
| `GET` | `/corp/accounts` | Get a single bank account | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; account_name * (string): Name of the account |
| `POST` | `/corp/accounts` | Create a bank account | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; account_name * (string): Name for the new account |
| `DELETE` | `/corp/accounts` | Delete a bank account | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; account_name * (string): |
| `GET` | `/corp/accounts/list` | List all bank accounts | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; page (integer): One-based page number. Values below 1 are clamped to page 1; values above the last page are clamped to the last page. Most lists contain 10 items per page. |
| `PATCH` | `/corp/accounts/deposit` | Deposit money into a bank account | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; account_name * (string): amount * ; amount * (number): Amount to deposit (> 0) |
| `PATCH` | `/corp/accounts/withdraw` | Withdraw money from a bank account | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; account_name * (string): amount * ; amount * (number): Amount to withdraw (> 0) |
| `PATCH` | `/corp/accounts/fees` | Set account fee | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; account_name * (string): fee_type * ; fee_type * (string): Case-sensitive account fee type. ; fee * (number): Fee percentage (e.g. 1.5 = 1.5%) |
| `POST` | `/corp/accounts/subusers` | Add an account sub-user | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; account_name * (string): subuser_uuid * ; subuser_uuid * (string($uuid)): |
| `DELETE` | `/corp/accounts/subusers` | Remove an account sub-user | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; account_name * (string): subuser_uuid * ; subuser_uuid * (string($uuid)): |
| `PATCH` | `/corp/accounts/transfer/account` | Transfer money between corporation accounts | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; account_name * (string): receiver_corp_id ; receiver_corp_id (integer): receiver_corp_name ; receiver_corp_name (string): receiver_account_name * ; receiver_account_name * (string): amount * ; amount * (number): |
| `PATCH` | `/corp/accounts/transfer/corp` | Transfer money from an account to another corporation | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; account_name * (string): receiver_corp_id ; receiver_corp_id (integer): receiver_corp_name ; receiver_corp_name (string): amount * ; amount * (number): |
| `GET` | `/corp/accounts/subusers/list` | List account sub-users | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; account_name * (string): page ; page (integer): One-based page number. Values below 1 are clamped to page 1; values above the last page are clamped to the last page. Most lists contain 10 items per page. ; include_corp_owner (boolean): Include the corp owner in the list |
| `GET` | `/corp/accounts/transactions` | Get a single account transaction | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; account_name * (string): transaction_id * ; transaction_id * (integer): |
| `GET` | `/corp/accounts/transactions/list` | List account transactions | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; account_name * (string): page ; page (integer): One-based page number. Values below 1 are clamped to page 1; values above the last page are clamped to the last page. Most lists contain 10 items per page. |

### CityCorp — Positions & Permissions

| Method | Path | What It Does | Key Parameters |
| --- | --- | --- | --- |
| `GET` | `/corp/positions` | Get a single corp position | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; position_id (integer): position_name ; position_name (string): |
| `POST` | `/corp/positions` | Create a corp position | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; position_name * (string): |
| `PATCH` | `/corp/positions` | Set a permission meta value on a position | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; position_name * (string): Name of the position to edit ; permission * (string): Existing permission ID or configured name ; meta_value * (integer): New value. Its type must match the permission's current meta-value type. |
| `DELETE` | `/corp/positions` | Delete a corp position | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; position_name (string): position_id ; position_id (integer): |
| `GET` | `/corp/positions/list` | List all corp positions | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; page (integer): One-based page number. Values below 1 are clamped to page 1; values above the last page are clamped to the last page. Most lists contain 10 items per page. |
| `POST` | `/corp/positions/permissions` | Add a permission to a position | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; position_id (integer): position_name ; position_name (string): permission * ; permission * (string): Configured permission name (case-insensitive). |
| `DELETE` | `/corp/positions/permissions` | Remove a permission from a position | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; position_id (integer): position_name ; position_name (string): permission * ; permission * (string): |
| `PATCH` | `/corp/positions/bonus` | Pay a bonus to every member of a position | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; position_name * (string): bonus * ; bonus * (number): |
| `PATCH` | `/corp/positions/commission` | Set a position commission percentage | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; position_name * (string): commission * ; commission * (number): Positive percentage. |
| `PATCH` | `/corp/positions/salary` | Set a position salary | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; position_name * (string): salary * ; salary * (number): |

### CityCorp — Stocks & Dividends

| Method | Path | What It Does | Key Parameters |
| --- | --- | --- | --- |
| `DELETE` | `/corp/delist` | Delist corp from the stock market | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) |
| `POST` | `/corp/ipo` | Issue an IPO for the corp | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; ticker * (string): Unique ticker symbol (max 4 characters) ; amount * (integer): Number of shares to issue. The initial owned stock value is 0; no price parameter is accepted. |
| `GET` | `/corp/stocks` | Get a single stock record | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; stock_id * (integer): |
| `GET` | `/corp/stocks/list` | List all stock records for a corp | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; page (integer): One-based page number. Values below 1 are clamped to page 1; values above the last page are clamped to the last page. Most lists contain 10 items per page. |
| `PATCH` | `/corp/stocks/sell/individual` | Sell individual shares on the market | share_id (integer): Numeric ID of the corp whose shares to sell ; share_name (string): Name of the corp whose shares to sell (alternative) ; amount * (integer): Number of shares to sell (> 0) ; price * (number): Price per share |
| `PATCH` | `/corp/stocks/transfer/individual` | Transfer individual shares to another owner | share_id (integer): share_name ; share_name (string): amount * ; amount * (integer): recipient_type * ; recipient_type * (string): Case-insensitive recipient type. ; recipient_id (string): UUID (player) or numeric ID (corp) of the recipient ; recipient_name (string): Name of the recipient (alternative) |
| `PATCH` | `/corp/stocks/sell/business` | Sell shares owned by a corporation | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; share_id (integer): share_name ; share_name (string): amount * ; amount * (integer): price * ; price * (number): |
| `PATCH` | `/corp/stocks/transfer/business` | Transfer shares owned by a corporation | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; share_id (integer): share_name ; share_name (string): amount * ; amount * (integer): recipient_type * ; recipient_type * (string): PLAYERCORP ; recipient_id (string): recipient_name ; recipient_name (string): |
| `PATCH` | `/corp/dividend` | Set corp dividend | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; dividend_type * (string): BALANCESALES ; dividend * (number): Balance-based value, or a 0–100 percentage for SALES. |
| `DELETE` | `/corp/dividend` | Disable corp dividend | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) |
| `PATCH` | `/corp/dividend/pay` | Pay out corp dividend to shareholders | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; price * (number): Amount paid per eligible share. Total cost is this value multiplied by eligible shares. |

### CityCorp — Tasks

| Method | Path | What It Does | Key Parameters |
| --- | --- | --- | --- |
| `GET` | `/corp/tasks` | Get a single task | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; task_id * (integer): |
| `POST` | `/corp/tasks` | Create a task | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; task_description * (string): Description of the task (subject to server char limit) ; task_reward * (number): Reward paid on completion (> 0, must not exceed corp balance) |
| `DELETE` | `/corp/tasks` | Delete a task | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; task_id * (integer): |
| `GET` | `/corp/tasks/list` | List all corp tasks | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; page (integer): One-based page number. Values below 1 are clamped to page 1; values above the last page are clamped to the last page. Most lists contain 10 items per page. |
| `PATCH` | `/corp/tasks/assign` | Claim / assign a task to yourself | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; task_id * (integer): |
| `PATCH` | `/corp/tasks/unassign` | Unassign / release a task | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; task_id * (integer): |

### CityCorp — Shops, Sales & Universal Prices

| Method | Path | What It Does | Key Parameters |
| --- | --- | --- | --- |
| `GET` | `/corp/shops` | Get a single corp shop | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; shop_id * (integer): |
| `GET` | `/corp/shops/list` | List all corp shops | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; page (integer): One-based page number. Values below 1 are clamped to page 1; values above the last page are clamped to the last page. Most lists contain 10 items per page. |
| `GET` | `/corp/sales` | Get a single corp shop sale | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; sale_id * (integer): |
| `GET` | `/corp/sales/list` | List corp shop sales | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; page (integer): One-based page number. Values below 1 are clamped to page 1; values above the last page are clamped to the last page. Most lists contain 10 items per page. |
| `GET` | `/sales/list` | Export global shop sales as CSV (admin only) | time * (integer($int64)): Unix timestamp in milliseconds; return rows whose timestamp is at or after this value. ; type * (string): Case-insensitive owner type: corporation-shop sales or personal-shop sales. |
| `GET` | `/corp/universalprices` | Get a single universal price entry | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; price_id (integer): ID of the price entry (alternative to item) ; item (string): Item name (alternative to price_id) |
| `POST` | `/corp/universalprices` | Add a universal price entry | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; item * (string): Display item name accepted by /items/list, for example Apple. ; buy_price (number): Buy price, or -1/omit to leave unset. At least one of buy_price or sell_price must be set. ; sell_price (number): Sell price, or -1/omit to leave unset. ; quantity * (integer): |
| `DELETE` | `/corp/universalprices` | Delete a universal price entry | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; price_id * (integer): buy_price * ; buy_price * (number): New buy price, or -1 to unset |
| `PATCH` | `/corp/universalprices/buy` | Set the buy price for a universal price entry | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; price_id * (integer): buy_price * ; buy_price * (number): New buy price, or -1 to unset |
| `PATCH` | `/corp/universalprices/sell` | Set the sell price for a universal price entry | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; price_id * (integer): sell_price * ; sell_price * (number): New sell price, or -1 to unset |
| `PATCH` | `/corp/universalprices/quantity` | Set the quantity for a universal price entry | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; price_id * (integer): quantity * ; quantity * (integer): |

### CityCorp — Commodities, Items & Player

| Method | Path | What It Does | Key Parameters |
| --- | --- | --- | --- |
| `GET` | `/commodity` | Get commodity market data for a single item | — |
| `GET` | `/items/list` | List all available item names | — |
| `GET` | `/player` | Get authenticated player's CityCorp profile | — |
| `GET` | `/player/sales` | Get a single player shop sale | sale_id * (integer): |
| `GET` | `/player/sales/list` | List authenticated player's shop sales | page (integer): One-based page number. Values below 1 are clamped to page 1; values above the last page are clamped to the last page. Most lists contain 10 items per page. |
| `GET` | `/player/shops` | Get a single player shop | page (integer): One-based page number. Values below 1 are clamped to page 1; values above the last page are clamped to the last page. Most lists contain 10 items per page. |
| `PATCH` | `/player/shopnotifications` | Toggle shop sale notifications | option (boolean): Set to true to enable, false to disable. Omit to toggle current state. |

### CityRealty (`https://api.cityrp.org/cityrealty`)

| Method | Path | What It Does | Key Parameters |
| --- | --- | --- | --- |
| `GET` | `/plot` | Get a single plot | plot_id (integer): Numeric plot ID (use instead of plot_name) ; plot_name (string): Plot name (use instead of plot_id) |
| `GET` | `/plot/list` | List plots | page (integer): One-based page number. Values below 1 are clamped to page 1; values above the last page are clamped to the last page. Most lists contain 10 items per page. ; owner_uuid (string($uuid)): Filter plots affiliated with this owner UUID. Use me for yourself. ; owner_name (string): Filter by owner name (alternative to owner_uuid) ; region_label (string): Comma-separated list of region label IDs or display names to filter by (e.g. downtown,commercial) |
| `GET` | `/realty/player` | Get authenticated player's CityRealty profile | — |

### Other Endpoints

| Method | Path | What It Does | Key Parameters |
| --- | --- | --- | --- |
| `GET` | `/corp/shareholders/list` | List shareholders | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; page (integer): One-based page number. Values below 1 are clamped to page 1; values above the last page are clamped to the last page. Most lists contain 10 items per page. |
| `GET` | `/corp/transactions` | Get a single corp transaction | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; transaction_id * (integer): |
| `GET` | `/corp/transactions/list` | List corp transactions | corp_id (integer): Numeric ID of the corporation (alternative to corp_name) ; corp_name (string): Name of the corporation (alternative to corp_id) ; page (integer): One-based page number. Values below 1 are clamped to page 1; values above the last page are clamped to the last page. Most lists contain 10 items per page. |

---

## 4. Live Events (WebSocket)

Connect to `wss://api.cityrp.org/citycorp` with your normal `crp_...` Basic Auth header (OAuth `crpoa_...` tokens are rejected on WebSocket):

```js
import WebSocket from 'ws';
const credentials = Buffer.from(`${uuid}:${token}`).toString('base64');
const ws = new WebSocket('wss://api.cityrp.org/citycorp', {
  headers: { Authorization: `Basic ${credentials}` },
});
ws.on('message', (data) => console.log(JSON.parse(data)));
```

- **Message Format:** `{ type: EVENT_TRIGGERED, name: <EventName>, event: { ... } }`
- **Registered CityCorp Events (31):**
  - **Corp:** `CorpAdvertiseEvent`, `CorpCreatedEvent`, `CorpDisbandEvent`, `CorpTransferOwnershipEvent`, `CorpDescriptionChangeEvent`, `CorpDiscordChangeEvent`, `CorpHQChangeEvent`, `CorpDepositEvent`, `CorpWithdrawEvent`
  - **Accounts:** `CorpAccountCreateEvent`, `CorpAccountChangeEvent`, `CorpAccountDeleteEvent`, `CorpAccountDepositEvent`, `CorpAccountWithdrawEvent`
  - **Staff:** `CorpHireEvent`, `CorpPromoteEvent`, `CorpDemoteEvent`, `CorpFireEvent`, `CorpResignEvent`
  - **Stocks:** `CorpIPOEvent`, `CorpDelistEvent`, `CorpDividendChangeEvent`, `StockSellEvent`, `StockTransferEvent`
  - **Tasks & Shops:** `CorpTaskCreateEvent`, `CorpTaskClaimEvent`, `CorpTaskCompleteEvent`, `CorpTaskDeleteEvent`, `CorpShopCreateEvent`, `CorpShopDeleteEvent`, `ShopChangeEvent`

---

## 5. Public Endpoints (No Auth Required)

| Purpose | Method & URL |
| --- | --- |
| **WorldGuard Regions** | `GET https://map.cityrp.org/tiles/worldpainted/markers/worldguard.json` |
| **Landmarks** | `GET https://map.cityrp.org/tiles/worldpainted/markers/landmarks.json` |
| **Transit Stops** | `GET https://map.cityrp.org/tiles/worldpainted/markers/transit.json` |
| **Map Settings** | `GET https://map.cityrp.org/tiles/settings.json` |
| **Crafty.gg Server Info** | `GET https://api.crafty.gg/api/v2/servers/play.cityrp.org` *(needs custom `User-Agent`)* |
| **Dashboard Status** | `GET https://dashboard.cityrp.org/api/server-status` |
| **mcstatus.io** | `GET https://api.mcstatus.io/v2/status/java/play.cityrp.org` |

# Email relay (Gmail through Google Apps Script)

**Why it exists:**
- Render's free plan blocks outgoing SMTP (ports 25, 465 and 587), so SMTP providers cannot send email from the live API.
- This relay sends over HTTPS instead, from the owner's own Gmail.
- It is free, needs no domain and has no provider review.
- The limit is about **100 emails a day**.

## Set it up (once, about 10 minutes)

**1. Create the script**
1. Signed in to the Gmail account that should send the emails, open https://script.google.com and click **New project**.
2. Rename it **Tutorial.com email relay**.
3. Replace everything in `Code.gs` with the contents of [Code.gs](Code.gs), then press **Ctrl+S**.

**2. Store the secret**
1. Make a secret: a random string of at least 32 letters and digits. A password manager's generator works well.
2. In the script, open **Project Settings** (gear icon) → **Script Properties** → **Add script property**.
3. Enter the property `RELAY_SECRET`, paste the secret as its value, then click **Save script properties**.

**3. Authorise sending**
1. In the editor, choose the function **authorizeOnce** in the toolbar and click **Run**.
2. Approve the permission request. On "Google hasn't verified this app", click **Advanced** → **Go to Tutorial.com email relay (unsafe)**. It is your own script.
3. A test email arrives in your inbox. You can delete it.

**4. Deploy the web app**
1. Click **Deploy** → **New deployment** → the gear icon → **Web app**.
2. Set **Execute as: Me** and **Who has access: Anyone**. The secret is what protects it.
3. Click **Deploy**, then copy the **Web app URL**. It ends in `/exec`.

**5. Connect the API**

| Setting | Value |
|---|---|
| `MAIL_RELAY_URL` | the Web app URL |
| `MAIL_RELAY_SECRET` | the same secret |

- **On Render:** open tutorial-com-api → **Environment** and add both settings. Then **Save, rebuild and deploy**.
- **Locally:** add both settings to `backend/api/.env`.

**Check it worked:**
- The API log says `Email: Gmail relay over HTTPS.`
- Signing up sends the code to the inbox.

## Notes

**Changing the script later:** use **Deploy** → **Manage deployments** → edit → **New version**, so the URL stays the same.

**If emails stop:**
- In the script, open **Executions** to see errors.
- The daily quota resets every 24 hours.

**Security:**
- Never commit the secret or paste it in chat.
- To rotate it, change the script property and `MAIL_RELAY_SECRET` together.

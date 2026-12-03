# StudyBloom — Read & Exam Studio

Smart document reader, interactive MCQ exam studio, and cloud-synced study library built for GitHub Pages + Firebase, with an optional Node.js + Puppeteer Google Lens backend.

## 1. Publish Directly on GitHub Pages (Static Frontend + Firebase)

1. Push all files in this folder to your GitHub repository.
2. Go to **Repository Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and folder `/ (root)`, then click **Save**.
4. Wait ~1 minute and open your live URL: `https://<your-username>.github.io/<repo-name>/`.

## 2. One-Time Firebase Console Setup

Open your Firebase project (`playingsite-8bd07`):

1. **Authentication → Sign-in method:** Enable **Google** and **Facebook** sign-in providers.
2. **Authentication → Settings → Authorized domains:** Add `<your-username>.github.io` (and `localhost` if testing locally).
3. **Realtime Database → Rules:** Allow authenticated users to read/write their own library:
   ```json
   {
     "rules": {
       "studybloom": {
         "users": {
           "$uid": {
             ".read": "auth != null && auth.uid == $uid",
             ".write": "auth != null && auth.uid == $uid"
           }
         }
       }
     }
   }
   ```

## 3. Optional: Connect Puppeteer Google Lens Scanner Backend

GitHub Pages only runs static frontend files (where the built-in 2-Column Browser Optical Reader works automatically). Whenever you want **Puppeteer Google Lens** precision or **Puppeteer A4 PDF export**:

```bash
cd backend
npm install
copy .env.example .env
npm start
```

- Open `http://localhost:3000` directly, **or** paste `http://localhost:3000` (or your deployed Render/Railway server URL) into the **Puppeteer Server URL** box inside StudyBloom on GitHub Pages and click **Connect**.

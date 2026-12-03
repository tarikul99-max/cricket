window.StudyBloom = {
  user: null,
  activeDoc: null,
  libraryDocs: [],
  uiLang: localStorage.getItem('sb_ui_lang') || 'en',
  backendUrl: localStorage.getItem('sb_backend_url') || (
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? window.location.origin
      : ''
  ),
  backendConnected: false,

  showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.add('hidden'), 3600);
  },

  switchTab(tabName) {
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabName}`);
    });
    if (tabName === 'library') {
      window.StudyBloom.renderLibrary();
    }
  },

  generateId() {
    return 'doc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  },

  async saveDocumentToCloud(docRecord) {
    const user = window.StudyBloom.user;
    if (!user) return docRecord;
    const { db } = window.FirebaseServices;
    const id = docRecord.id || window.StudyBloom.generateId();
    const payload = {
      ...docRecord,
      id,
      updatedAt: new Date().toISOString()
    };

    try {
      await db.ref(`studybloom/users/${user.uid}/library/${id}`).set(payload);
    } catch (err) {
      // Fallback to localStorage if Realtime Database rules block writes
      const localKey = `sb_lib_${user.uid}`;
      const existing = JSON.parse(localStorage.getItem(localKey) || '[]');
      const idx = existing.findIndex((d) => d.id === id);
      if (idx >= 0) existing[idx] = payload;
      else existing.unshift(payload);
      localStorage.setItem(localKey, JSON.stringify(existing.slice(0, 40)));
      window.StudyBloom.libraryDocs = existing;
      window.StudyBloom.renderLibrary();
    }
    return payload;
  },

  async updateBestScore(docId, scorePercent) {
    const user = window.StudyBloom.user;
    if (!user || !docId) return;
    const existing = window.StudyBloom.libraryDocs.find((d) => d.id === docId);
    const prev = existing && typeof existing.bestScore === 'number' ? existing.bestScore : -1;
    if (scorePercent <= prev) return;

    const { db } = window.FirebaseServices;
    try {
      await db.ref(`studybloom/users/${user.uid}/library/${docId}/bestScore`).set(scorePercent);
    } catch (_) {
      const localKey = `sb_lib_${user.uid}`;
      const list = JSON.parse(localStorage.getItem(localKey) || '[]');
      const target = list.find((d) => d.id === docId);
      if (target) {
        target.bestScore = scorePercent;
        localStorage.setItem(localKey, JSON.stringify(list));
      }
    }
  },

  async deleteDocumentFromCloud(docId) {
    const user = window.StudyBloom.user;
    if (!user || !docId) return;
    const { db } = window.FirebaseServices;
    try {
      await db.ref(`studybloom/users/${user.uid}/library/${docId}`).remove();
    } catch (_) {
      const localKey = `sb_lib_${user.uid}`;
      const list = JSON.parse(localStorage.getItem(localKey) || '[]').filter((d) => d.id !== docId);
      localStorage.setItem(localKey, JSON.stringify(list));
      window.StudyBloom.libraryDocs = list;
      window.StudyBloom.renderLibrary();
    }
  }
};

(function initAuthAndLibrary() {
  const { auth, db, googleProvider, facebookProvider } = window.FirebaseServices;

  const authGate = document.getElementById('authGate');
  const appShell = document.getElementById('appShell');
  const btnGoogle = document.getElementById('btnGoogleStart');
  const btnFacebook = document.getElementById('btnFacebookStart');
  const authErrorBox = document.getElementById('authErrorBox');
  const logoutBtn = document.getElementById('logoutBtn');
  const userAvatar = document.getElementById('userAvatar');
  const userNameDisplay = document.getElementById('userNameDisplay');

  let activeDbRef = null;

  function showAuthError(message) {
    authErrorBox.textContent = message;
    authErrorBox.classList.remove('hidden');
  }

  function clearAuthError() {
    authErrorBox.textContent = '';
    authErrorBox.classList.add('hidden');
  }

  function formatFirebaseAuthError(err, providerName) {
    const code = err && err.code ? err.code : '';
    if (code === 'auth/unauthorized-domain') {
      return `Add "${window.location.hostname}" to Firebase Console → Authentication → Settings → Authorized domains.`;
    }
    if (code === 'auth/operation-not-allowed') {
      return `Enable ${providerName} Sign-In in Firebase Console → Authentication → Sign-in method.`;
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Sign-in window was closed before completing login.';
    }
    if (code === 'auth/account-exists-with-different-credential') {
      return 'An account already exists with this email using a different sign-in provider.';
    }
    return err.message || 'Could not complete sign-in.';
  }

  function renderSignedInUI(userObj) {
    window.StudyBloom.user = userObj;
    localStorage.setItem('sb_user_cache', JSON.stringify(userObj));
    userNameDisplay.textContent = userObj.displayName || userObj.email || 'Student';

    if (userObj.photoURL) {
      userAvatar.innerHTML = `<img src="${userObj.photoURL}" alt="Profile" class="avatar-img" />`;
    } else {
      userAvatar.textContent = (userObj.displayName || userObj.email || 'S').charAt(0).toUpperCase();
    }

    authGate.classList.add('hidden');
    appShell.classList.remove('hidden');
  }

  function renderSignedOutUI() {
    window.StudyBloom.user = null;
    window.StudyBloom.libraryDocs = [];
    localStorage.removeItem('sb_user_cache');
    if (activeDbRef) {
      activeDbRef.off();
      activeDbRef = null;
    }
    appShell.classList.add('hidden');
    authGate.classList.remove('hidden');
  }

  function subscribeUserLibrary(uid) {
    if (activeDbRef) activeDbRef.off();
    activeDbRef = db.ref(`studybloom/users/${uid}/library`);

    activeDbRef.on(
      'value',
      (snapshot) => {
        const val = snapshot.val() || {};
        const list = Object.values(val).sort(
          (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
        );
        window.StudyBloom.libraryDocs = list;
        window.StudyBloom.renderLibrary();
      },
      () => {
        // Fallback to localStorage if Realtime Database rules deny access
        const localKey = `sb_lib_${uid}`;
        window.StudyBloom.libraryDocs = JSON.parse(localStorage.getItem(localKey) || '[]');
        window.StudyBloom.renderLibrary();
      }
    );
  }

  window.StudyBloom.renderLibrary = function renderLibrary() {
    const grid = document.getElementById('libraryGrid');
    const search = (document.getElementById('librarySearch').value || '').toLowerCase();
    const docs = (window.StudyBloom.libraryDocs || []).filter((d) =>
      (d.title || '').toLowerCase().includes(search)
    );

    if (docs.length === 0) {
      grid.innerHTML = `<div class="empty-state"><p class="muted">No saved pages yet. Scan your first book page!</p></div>`;
      return;
    }

    grid.innerHTML = docs
      .map(
        (doc) => `
        <div class="lib-card">
          <div>
            <h4>${doc.title || 'Untitled Study Page'}</h4>
            <p class="muted" style="font-size:12.5px;margin:0;">
              ${doc.mcqs ? doc.mcqs.length : 0} MCQs •
              ${typeof doc.bestScore === 'number' ? `Best Score: ${doc.bestScore}%` : 'Not tested yet'}
            </p>
          </div>
          <div class="lib-actions">
            <button class="primary-btn small" data-open-doc="${doc.id}">Read</button>
            <button class="secondary-btn small" data-exam-doc="${doc.id}">Exam</button>
            <button class="text-danger-btn" data-del-doc="${doc.id}">Delete</button>
          </div>
        </div>`
      )
      .join('');

    grid.querySelectorAll('[data-open-doc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const doc = window.StudyBloom.libraryDocs.find((d) => d.id === btn.dataset.openDoc);
        if (doc) window.StudyBloom.openDocument(doc, 'reader');
      });
    });

    grid.querySelectorAll('[data-exam-doc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const doc = window.StudyBloom.libraryDocs.find((d) => d.id === btn.dataset.examDoc);
        if (doc) window.StudyBloom.openDocument(doc, 'exam');
      });
    });

    grid.querySelectorAll('[data-del-doc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.StudyBloom.deleteDocumentFromCloud(btn.dataset.delDoc);
      });
    });
  };

  // Zero-flash startup from cached Firebase user while auth state verifies
  const cachedUser = localStorage.getItem('sb_user_cache');
  if (cachedUser) {
    try {
      renderSignedInUI(JSON.parse(cachedUser));
    } catch (_) {
      renderSignedOutUI();
    }
  }

  // Handle redirect results automatically (mobile browsers or blocked popups)
  auth.getRedirectResult().catch((err) => {
    if (err && err.code) showAuthError(formatFirebaseAuthError(err, 'Social'));
  });

  // Persistent Firebase Auth state listener
  auth.onAuthStateChanged((fbUser) => {
    if (fbUser) {
      const userObj = {
        uid: fbUser.uid,
        displayName: fbUser.displayName || fbUser.email || 'Student',
        email: fbUser.email || '',
        photoURL: fbUser.photoURL || ''
      };
      renderSignedInUI(userObj);
      subscribeUserLibrary(fbUser.uid);

      // Update profile metadata in Firebase Realtime Database
      db.ref(`studybloom/users/${fbUser.uid}/profile`)
        .set({
          name: userObj.displayName,
          email: userObj.email,
          lastLoginAt: new Date().toISOString()
        })
        .catch(() => {});
    } else {
      renderSignedOutUI();
    }
  });

  async function signInWithProvider(provider, label) {
    clearAuthError();
    try {
      await auth.signInWithPopup(provider);
      window.StudyBloom.showToast(`Signed in with ${label}!`);
    } catch (err) {
      if (err && err.code === 'auth/popup-blocked') {
        await auth.signInWithRedirect(provider);
        return;
      }
      showAuthError(formatFirebaseAuthError(err, label));
    }
  }

  btnGoogle.addEventListener('click', () => signInWithProvider(googleProvider, 'Gmail'));
  btnFacebook.addEventListener('click', () => signInWithProvider(facebookProvider, 'Facebook'));

  logoutBtn.addEventListener('click', async () => {
    await auth.signOut().catch(() => {});
    renderSignedOutUI();
    window.StudyBloom.showToast('Signed out.');
  });

  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => window.StudyBloom.switchTab(btn.dataset.tab));
  });

  document.getElementById('librarySearch').addEventListener('input', () => {
    window.StudyBloom.renderLibrary();
  });

  // Bilingual UI switcher
  const i18n = {
    en: {
      nav_scan: 'Scan Page',
      nav_read: 'Read Mode',
      nav_exam: 'Exam Mode',
      nav_library: 'My Library',
      scan_title: 'Smart Document Scanner',
      scan_sub: 'Upload textbook or 2-column MCQ guidebook photos for high-precision reading.',
      drop_heading: 'Drop book pages here or click to browse',
      scan_settings: 'Scan Settings'
    },
    bn: {
      nav_scan: 'পেজ স্ক্যান',
      nav_read: 'পড়ার মোড',
      nav_exam: 'পরীক্ষা মোড',
      nav_library: 'আমার লাইব্রেরি',
      scan_title: 'স্মার্ট ডকুমেন্ট স্ক্যানার',
      scan_sub: 'বই বা ২-কলাম এমসিকিউ গাইড পেজের ছবি আপলোড করে নিখুঁতভাবে পড়ুন।',
      drop_heading: 'বইয়ের ছবি এখানে ছাড়ুন বা ক্লিক করে বেছে নিন',
      scan_settings: 'স্ক্যান সেটিংস'
    }
  };

  function applyUiLang() {
    const dict = i18n[window.StudyBloom.uiLang] || i18n.en;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.dataset.i18n;
      if (dict[key]) el.textContent = dict[key];
    });
  }

  document.getElementById('langToggleBtn').addEventListener('click', () => {
    window.StudyBloom.uiLang = window.StudyBloom.uiLang === 'en' ? 'bn' : 'en';
    localStorage.setItem('sb_ui_lang', window.StudyBloom.uiLang);
    applyUiLang();
  });
  applyUiLang();
})();

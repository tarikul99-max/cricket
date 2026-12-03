(function initExam() {
  const examEmptyState = document.getElementById('examEmptyState');
  const examContainer = document.getElementById('examContainer');
  const examTitle = document.getElementById('examTitle');
  const examProgressFill = document.getElementById('examProgressFill');
  const examCounter = document.getElementById('examCounter');
  const examTimer = document.getElementById('examTimer');
  const instantCheckToggle = document.getElementById('instantCheckToggle');
  const examQuestionsList = document.getElementById('examQuestionsList');
  const questionNavGrid = document.getElementById('questionNavGrid');
  const submitExamBtn = document.getElementById('submitExamBtn');
  const scoreCard = document.getElementById('scoreCard');
  const scoreRingFill = document.getElementById('scoreRingFill');
  const scorePercentText = document.getElementById('scorePercentText');
  const scoreHeadline = document.getElementById('scoreHeadline');
  const scoreSummaryText = document.getElementById('scoreSummaryText');
  const retakeWrongBtn = document.getElementById('retakeWrongBtn');
  const retakeAllBtn = document.getElementById('retakeAllBtn');
  const downloadExamPdfBtn = document.getElementById('downloadExamPdfBtn');

  let activeQuestions = [];
  let userAnswers = {};
  let submitted = false;
  let currentFilter = 'all';
  let timerSeconds = 0;
  let timerInterval = null;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function startTimer() {
    clearInterval(timerInterval);
    timerSeconds = 0;
    examTimer.textContent = '00:00';
    timerInterval = setInterval(() => {
      timerSeconds++;
      const mm = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
      const ss = String(timerSeconds % 60).padStart(2, '0');
      examTimer.textContent = `${mm}:${ss}`;
    }, 1000);
  }

  function updateProgress() {
    const total = activeQuestions.length;
    const answered = Object.keys(userAnswers).length;
    examCounter.textContent = `${answered} / ${total} Answered`;
    examProgressFill.style.width = total > 0 ? `${Math.round((answered / total) * 100)}%` : '0%';
  }

  function renderNavGrid() {
    questionNavGrid.innerHTML = activeQuestions
      .map((q, idx) => {
        const picked = userAnswers[idx];
        let cls = '';
        if (submitted || (instantCheckToggle.checked && picked !== undefined)) {
          if (picked === undefined) cls = '';
          else if (q.correctIndex >= 0) cls = picked === q.correctIndex ? 'correct' : 'wrong';
          else cls = 'answered';
        } else if (picked !== undefined) {
          cls = 'answered';
        }
        return `<button class="nav-dot ${cls}" data-jump="${idx}">${escapeHtml(q.number || idx + 1)}</button>`;
      })
      .join('');

    questionNavGrid.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = document.getElementById(`examQ_${btn.dataset.jump}`);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
  }

  function renderQuestions() {
    const instant = instantCheckToggle.checked;

    examQuestionsList.innerHTML = activeQuestions
      .map((q, idx) => {
        const picked = userAnswers[idx];
        const reveal = submitted || (instant && picked !== undefined);

        if (submitted && currentFilter === 'wrong' && picked === q.correctIndex) return '';
        if (submitted && currentFilter === 'correct' && picked !== q.correctIndex) return '';

        const labels = q.optionLabels || ['ক', 'খ', 'গ', 'ঘ'];
        const optionsMarkup = (q.options || [])
          .map((opt, oi) => {
            let cls = '';
            if (reveal && q.correctIndex >= 0) {
              if (oi === q.correctIndex) cls = 'correct';
              else if (oi === picked) cls = 'wrong';
            } else if (oi === picked) {
              cls = 'selected';
            }
            return `
              <button class="exam-opt-btn ${cls}" data-q="${idx}" data-o="${oi}" ${submitted ? 'disabled' : ''}>
                <strong>(${escapeHtml(labels[oi] || String.fromCharCode(65 + oi))})</strong> ${escapeHtml(opt)}
              </button>`;
          })
          .join('');

        return `
          <div class="exam-q-card" id="examQ_${idx}">
            <div class="exam-q-head">${escapeHtml(q.number || idx + 1)}. ${escapeHtml(q.question)}</div>
            <div class="exam-options">${optionsMarkup}</div>
          </div>`;
      })
      .join('');

    examQuestionsList.querySelectorAll('.exam-opt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (submitted) return;
        const qi = Number(btn.dataset.q);
        const oi = Number(btn.dataset.o);
        userAnswers[qi] = oi;
        updateProgress();
        renderQuestions();
        renderNavGrid();
      });
    });
  }

  function startSession(questions, title) {
    activeQuestions = questions;
    userAnswers = {};
    submitted = false;
    currentFilter = 'all';
    examTitle.textContent = title || 'Practice Exam';
    scoreCard.classList.add('hidden');
    submitExamBtn.classList.remove('hidden');

    if (!activeQuestions || activeQuestions.length === 0) {
      examEmptyState.classList.remove('hidden');
      examContainer.classList.add('hidden');
      clearInterval(timerInterval);
      return;
    }

    examEmptyState.classList.add('hidden');
    examContainer.classList.remove('hidden');
    updateProgress();
    renderQuestions();
    renderNavGrid();
    startTimer();
  }

  window.StudyBloom.loadExam = function loadExam(doc) {
    if (!doc) return;
    startSession(doc.mcqs || [], doc.title);
  };

  submitExamBtn.addEventListener('click', async () => {
    submitted = true;
    clearInterval(timerInterval);
    submitExamBtn.classList.add('hidden');

    const graded = activeQuestions.filter((q) => q.correctIndex >= 0);
    const total = graded.length || activeQuestions.length;
    let correct = 0;
    let wrong = 0;

    activeQuestions.forEach((q, idx) => {
      if (q.correctIndex < 0) return;
      if (userAnswers[idx] === q.correctIndex) correct++;
      else wrong++;
    });

    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    scoreCard.classList.remove('hidden');
    scorePercentText.textContent = `${pct}%`;

    const circumference = 326.7;
    scoreRingFill.style.strokeDashoffset = String(circumference - (pct / 100) * circumference);

    scoreHeadline.textContent =
      pct >= 80
        ? 'Outstanding Work!'
        : pct >= 50
        ? 'Good Effort — Keep Practicing!'
        : 'Review Wrong Answers & Try Again';
    scoreSummaryText.textContent = `Correct: ${correct} • Wrong/Skipped: ${wrong} • Time: ${examTimer.textContent}`;
    retakeWrongBtn.classList.toggle('hidden', wrong === 0);

    renderQuestions();
    renderNavGrid();

    const doc = window.StudyBloom.activeDoc;
    if (doc && doc.id) {
      await window.StudyBloom.updateBestScore(doc.id, pct);
    }
  });

  document.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentFilter = btn.dataset.filter;
      document.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderQuestions();
    });
  });

  retakeWrongBtn.addEventListener('click', () => {
    const wrongList = activeQuestions.filter(
      (q, idx) => q.correctIndex >= 0 && userAnswers[idx] !== q.correctIndex
    );
    if (wrongList.length > 0) {
      startSession(wrongList, `${examTitle.textContent} (Wrong Questions Retake)`);
    }
  });

  retakeAllBtn.addEventListener('click', () => {
    const doc = window.StudyBloom.activeDoc;
    if (doc) startSession(doc.mcqs || [], doc.title);
  });

  instantCheckToggle.addEventListener('change', () => {
    renderQuestions();
    renderNavGrid();
  });

  downloadExamPdfBtn.addEventListener('click', () => {
    window.StudyBloom.exportPdf(false);
  });
})();

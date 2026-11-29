document.addEventListener('DOMContentLoaded', () => {

  // Elements
  const tabButtons = document.querySelectorAll('.tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');

  const inputUrl = document.getElementById('url');
  const inputAppName = document.getElementById('appName');
  const inputPackageName = document.getElementById('packageName');
  const inputLogo = document.getElementById('appLogo');
  const iconPreview = document.getElementById('iconPreview');
  const inputIconDataUrl = document.getElementById('iconDataUrl');
  const inputIconRemoteUrl = document.getElementById('iconRemoteUrl');
  const iconStatusBadge = document.getElementById('iconStatusBadge');
  const btnResetIcon = document.getElementById('btnResetIcon');
  const btnInspectUrl = document.getElementById('btnInspectUrl');

  const inputSplashSubtitle = document.getElementById('splashSubtitle');
  const inputSplashDuration = document.getElementById('splashDuration');
  const splashDurationValue = document.getElementById('splashDurationValue');
  const inputSplashBgStart = document.getElementById('splashBgStart');
  const inputSplashBgStartText = document.getElementById('splashBgStartText');
  const inputSplashBgEnd = document.getElementById('splashBgEnd');
  const inputSplashBgEndText = document.getElementById('splashBgEndText');
  const inputPrimaryColor = document.getElementById('primaryColor');
  const inputPrimaryColorText = document.getElementById('primaryColorText');
  const inputStatusBarColor = document.getElementById('statusBarColor');
  const inputStatusBarColorText = document.getElementById('statusBarColorText');
  const inputExitToast = document.getElementById('exitToastMessage');

  // Simulator Elements
  const simStatusBar = document.getElementById('simStatusBar');
  const simSplashLayer = document.getElementById('simSplashLayer');
  const simSplashAnimTarget = document.getElementById('simSplashAnimTarget');
  const simSplashLogo = document.getElementById('simSplashLogo');
  const simSplashTitle = document.getElementById('simSplashTitle');
  const simSplashSubtitle = document.getElementById('simSplashSubtitle');
  const simWebView = document.getElementById('simWebView');
  const simProgressBar = document.getElementById('simProgressBar');
  const simOfflineLayer = document.getElementById('simOfflineLayer');
  const simToast = document.getElementById('simToast');

  const btnPlaySplashSim = document.getElementById('btnPlaySplashSim');
  const simBtnReplaySplash = document.getElementById('simBtnReplaySplash');
  const simBtnTestBack = document.getElementById('simBtnTestBack');
  const simBtnToggleOffline = document.getElementById('simBtnToggleOffline');
  const simBtnRefresh = document.getElementById('simBtnRefresh');
  const simBtnRetry = document.getElementById('simBtnRetry');

  // Build Modal Elements
  const buildModal = document.getElementById('buildModal');
  const modalProgressBar = document.getElementById('modalProgressBar');
  const modalStepText = document.getElementById('modalStepText');
  const terminalBox = document.getElementById('terminalBox');
  const successDownloadBox = document.getElementById('successDownloadBox');
  const btnCloseModal = document.getElementById('btnCloseModal');
  const btnDownloadApk = document.getElementById('btnDownloadApk');
  const btnDownloadSource = document.getElementById('btnDownloadSource');
  const qrCodeImg = document.getElementById('qrCodeImg');
  const resAppName = document.getElementById('resAppName');
  const resPackageName = document.getElementById('resPackageName');
  const resFileSize = document.getElementById('resFileSize');
  const resSha256 = document.getElementById('resSha256');

  // Recent Builds Elements
  const btnRecentBuilds = document.getElementById('btnRecentBuilds');
  const recentModal = document.getElementById('recentModal');
  const btnCloseRecentModal = document.getElementById('btnCloseRecentModal');
  const recentList = document.getElementById('recentList');

  // Form
  const apkForm = document.getElementById('apkForm');

  // Mobile View Switcher (Configuration vs Simulator)
  const btnViewConfig = document.getElementById('btnViewConfig');
  const btnViewSim = document.getElementById('btnViewSim');

  if (btnViewConfig && btnViewSim) {
    btnViewConfig.addEventListener('click', () => {
      btnViewConfig.classList.add('active');
      btnViewSim.classList.remove('active');
      document.body.classList.remove('show-simulator');
    });

    btnViewSim.addEventListener('click', () => {
      btnViewSim.classList.add('active');
      btnViewConfig.classList.remove('active');
      document.body.classList.add('show-simulator');
      triggerSplashAnimation();
    });
  }

  // 1. Tab Switching
  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      tabButtons.forEach(b => b.classList.remove('active'));
      tabContents.forEach(c => c.style.display = 'none');

      btn.classList.add('active');
      const targetId = btn.getAttribute('data-tab');
      const targetContent = document.getElementById(targetId);
      if (targetContent) targetContent.style.display = 'block';
    });
  });

  // 2. Real-time Simulator Bindings
  inputAppName.addEventListener('input', (e) => {
    const val = e.target.value.trim() || 'My Native App';
    simSplashTitle.textContent = val;
  });

  inputSplashSubtitle.addEventListener('input', (e) => {
    simSplashSubtitle.textContent = e.target.value.trim();
  });

  inputSplashDuration.addEventListener('input', (e) => {
    splashDurationValue.textContent = (e.target.value / 1000).toFixed(1) + 's';
  });

  // Gradient Pickers sync
  function updateSplashGradient() {
    const start = inputSplashBgStart.value;
    const end = inputSplashBgEnd.value;
    inputSplashBgStartText.value = start;
    inputSplashBgEndText.value = end;
    simSplashLayer.style.background = `linear-gradient(135deg, ${start}, ${end})`;
  }

  inputSplashBgStart.addEventListener('input', updateSplashGradient);
  inputSplashBgEnd.addEventListener('input', updateSplashGradient);
  inputSplashBgStartText.addEventListener('input', (e) => {
    inputSplashBgStart.value = e.target.value;
    updateSplashGradient();
  });
  inputSplashBgEndText.addEventListener('input', (e) => {
    inputSplashBgEnd.value = e.target.value;
    updateSplashGradient();
  });

  // Status Bar Color sync
  function updateStatusBar() {
    const color = inputStatusBarColor.value;
    inputStatusBarColorText.value = color;
    simStatusBar.style.background = color;
  }
  inputStatusBarColor.addEventListener('input', updateStatusBar);
  inputStatusBarColorText.addEventListener('input', (e) => {
    inputStatusBarColor.value = e.target.value;
    updateStatusBar();
  });

  // Primary Accent Color sync
  inputPrimaryColor.addEventListener('input', (e) => {
    inputPrimaryColorText.value = e.target.value;
    simProgressBar.style.background = e.target.value;
  });
  inputPrimaryColorText.addEventListener('input', (e) => {
    inputPrimaryColor.value = e.target.value;
    simProgressBar.style.background = e.target.value;
  });

  // Logo file upload handler
  inputLogo.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        iconPreview.src = evt.target.result;
        simSplashLogo.src = evt.target.result;
        inputIconDataUrl.value = evt.target.result;
        inputIconRemoteUrl.value = '';
        if (iconStatusBadge) {
          iconStatusBadge.textContent = `Custom File (${file.name})`;
          iconStatusBadge.style.color = '#34D399';
        }
        if (btnResetIcon) btnResetIcon.style.display = 'inline-block';
      };
      reader.readAsDataURL(file);
    }
  });

  // Reset icon to default
  if (btnResetIcon) {
    btnResetIcon.addEventListener('click', () => {
      inputLogo.value = '';
      inputIconDataUrl.value = '';
      inputIconRemoteUrl.value = '';
      iconPreview.src = 'default_icon.png';
      simSplashLogo.src = 'default_icon.png';
      if (iconStatusBadge) {
        iconStatusBadge.textContent = 'Default Engine Icon';
        iconStatusBadge.style.color = '#38BDF8';
      }
      btnResetIcon.style.display = 'none';
    });
  }

  // Animation selection
  function getSelectedAnimation() {
    const checked = document.querySelector('input[name="splashAnimation"]:checked');
    return checked ? checked.value : 'zoom';
  }

  document.querySelectorAll('input[name="splashAnimation"]').forEach(radio => {
    radio.addEventListener('change', () => {
      triggerSplashAnimation();
    });
  });

  // Play Splash Animation in Simulator
  function triggerSplashAnimation() {
    const animType = getSelectedAnimation();
    simSplashLayer.style.display = 'flex';
    simSplashLayer.style.opacity = '1';

    // Reset animation class
    simSplashAnimTarget.className = '';
    void simSplashAnimTarget.offsetWidth; // trigger reflow
    simSplashAnimTarget.classList.add(`anim-${animType}`);

    const duration = parseInt(inputSplashDuration.value, 10) || 2200;
    setTimeout(() => {
      simSplashLayer.style.opacity = '0';
      setTimeout(() => {
        simSplashLayer.style.display = 'none';
      }, 400);
    }, duration);
  }

  btnPlaySplashSim.addEventListener('click', triggerSplashAnimation);
  simBtnReplaySplash.addEventListener('click', triggerSplashAnimation);

  // Simulator Live Preview Loader (Uses Proxy to bypass X-Frame-Options)
  let previewDebounceTimer = null;
  function updateSimulatorPreview(url) {
    let cleanUrl = (url || '').trim();
    if (!cleanUrl) return;
    if (!/^https?:\/\//i.test(cleanUrl)) cleanUrl = 'https://' + cleanUrl;

    simProgressBar.style.width = '35%';
    simWebView.src = `/api/simulator-proxy?url=${encodeURIComponent(cleanUrl)}`;

    simWebView.onload = () => {
      simProgressBar.style.width = '100%';
      setTimeout(() => { simProgressBar.style.width = '0%'; }, 400);
    };
  }

  // URL Change in Simulator (Real-time paste, change, typing)
  inputUrl.addEventListener('input', (e) => {
    clearTimeout(previewDebounceTimer);
    previewDebounceTimer = setTimeout(() => {
      updateSimulatorPreview(e.target.value);
    }, 700);
  });

  inputUrl.addEventListener('change', (e) => {
    updateSimulatorPreview(e.target.value);
  });

  inputUrl.addEventListener('paste', () => {
    setTimeout(() => {
      updateSimulatorPreview(inputUrl.value);
    }, 50);
  });

  // Auto-Detect Site Metadata
  btnInspectUrl.addEventListener('click', async () => {
    const url = inputUrl.value.trim();
    if (!url) return alert('Please enter a website URL first.');

    btnInspectUrl.textContent = '⏳ Inspecting...';
    btnInspectUrl.disabled = true;

    try {
      const res = await fetch('/api/inspect-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url })
      });
      const data = await res.json();
      if (data.success) {
        inputUrl.value = data.formattedUrl;
        if (data.suggestedName) {
          inputAppName.value = data.suggestedName;
          simSplashTitle.textContent = data.suggestedName;
        }
        if (data.suggestedPackage) {
          inputPackageName.value = data.suggestedPackage;
        }
        if (data.iconUrl) {
          iconPreview.src = data.iconUrl;
          simSplashLogo.src = data.iconUrl;
          if (inputIconRemoteUrl) inputIconRemoteUrl.value = data.iconUrl;
          if (inputIconDataUrl) inputIconDataUrl.value = '';
          if (inputLogo) inputLogo.value = '';
          if (iconStatusBadge) {
            iconStatusBadge.textContent = `Auto-Detected (${data.iconSource || 'High-Res'})`;
            iconStatusBadge.style.color = '#38BDF8';
          }
          if (btnResetIcon) btnResetIcon.style.display = 'inline-block';
        }
        // Update simulator webview via proxy
        updateSimulatorPreview(data.formattedUrl);
      } else {
        alert('Could not inspect website: ' + (data.error || 'Server unreachable'));
      }
    } catch (err) {
      alert('Error connecting to server.');
    } finally {
      btnInspectUrl.textContent = '🔍 Auto-Detect';
      btnInspectUrl.disabled = false;
    }
  });

  // Simulator Back Button Test
  let lastBackClick = 0;
  let toastTimer = null;
  simBtnTestBack.addEventListener('click', () => {
    const now = Date.now();
    const exitMsg = inputExitToast.value.trim() || 'Press back again to exit';

    if (now - lastBackClick < 2000) {
      // Exiting app
      simToast.textContent = '👋 App Exited';
      simToast.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { simToast.classList.remove('show'); }, 1500);
      lastBackClick = 0;
    } else {
      lastBackClick = now;
      simToast.textContent = exitMsg;
      simToast.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { simToast.classList.remove('show'); }, 2000);
    }
  });

  // Simulator Offline Toggle
  simBtnToggleOffline.addEventListener('click', () => {
    const isOffline = simOfflineLayer.classList.toggle('active');
    simBtnToggleOffline.classList.toggle('active', isOffline);
  });

  simBtnRetry.addEventListener('click', () => {
    simProgressBar.style.width = '40%';
    setTimeout(() => {
      simProgressBar.style.width = '100%';
      simOfflineLayer.classList.remove('active');
      simBtnToggleOffline.classList.remove('active');
      updateSimulatorPreview(inputUrl.value);
    }, 600);
    setTimeout(() => { simProgressBar.style.width = '0%'; }, 900);
  });

  // Simulator Pull-to-refresh
  simBtnRefresh.addEventListener('click', () => {
    simProgressBar.style.width = '30%';
    setTimeout(() => { simProgressBar.style.width = '80%'; }, 400);
    setTimeout(() => {
      simProgressBar.style.width = '100%';
      updateSimulatorPreview(inputUrl.value);
    }, 700);
    setTimeout(() => { simProgressBar.style.width = '0%'; }, 1000);
  });

  // 3. Form Submission & Build Pipeline Execution
  apkForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const formData = new FormData(apkForm);

    // Ensure icon fields are explicitly included
    if (inputIconDataUrl && inputIconDataUrl.value) {
      formData.set('iconDataUrl', inputIconDataUrl.value);
    }
    if (inputIconRemoteUrl && inputIconRemoteUrl.value) {
      formData.set('iconRemoteUrl', inputIconRemoteUrl.value);
    }
    // Fallback: if no file was uploaded and no hidden fields set, but preview has a custom image
    if ((!formData.get('appLogo') || formData.get('appLogo').size === 0) && !formData.get('iconDataUrl') && !formData.get('iconRemoteUrl')) {
      const currentSrc = iconPreview ? iconPreview.src : '';
      if (currentSrc && !currentSrc.endsWith('/default_icon.png') && !currentSrc.endsWith('default_icon.png')) {
        if (currentSrc.startsWith('data:image')) {
          formData.set('iconDataUrl', currentSrc);
        } else if (currentSrc.startsWith('http')) {
          formData.set('iconRemoteUrl', currentSrc);
        }
      }
    }

    // Show modal & reset terminal
    buildModal.classList.add('active');
    terminalBox.innerHTML = '';
    successDownloadBox.style.display = 'none';
    btnCloseModal.style.display = 'none';
    modalProgressBar.style.width = '5%';
    modalStepText.textContent = 'Initializing Android build environment...';

    appendTerminalLog(0, 'Submitting configuration to native build engine...');

    try {
      const response = await fetch('/api/build', {
        method: 'POST',
        body: formData
      });

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to start build');
      }

      const buildId = data.buildId;
      listenToBuildEvents(buildId);

    } catch (err) {
      appendTerminalLog(-1, `ERROR: ${err.message}`);
      modalStepText.textContent = 'Build failed: ' + err.message;
      modalProgressBar.style.background = '#EF4444';
      btnCloseModal.style.display = 'block';
    }
  });

  // SSE Event Listener for Build Steps
  function listenToBuildEvents(buildId) {
    const eventSource = new EventSource(`/api/build-events/${buildId}`);

    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);

      if (data.step !== undefined) {
        const stepNum = data.step;
        const title = data.title;
        const details = data.details || '';

        appendTerminalLog(stepNum, `${title} ${details ? '(' + details + ')' : ''}`);

        if (stepNum > 0 && stepNum <= 10) {
          modalProgressBar.style.width = `${Math.min(stepNum * 10, 95)}%`;
          modalStepText.textContent = title;
        }

        if (stepNum === 100 || data.status === 'ready') {
          // Success!
          modalProgressBar.style.width = '100%';
          modalProgressBar.style.background = '#10B981';
          modalStepText.textContent = 'Production APK Successfully Built!';
          eventSource.close();

          showSuccessDownload(data.result);
        } else if (stepNum === -1 || data.status === 'error') {
          modalProgressBar.style.background = '#EF4444';
          modalStepText.textContent = 'Build failed: ' + (data.error || 'Check logs');
          btnCloseModal.style.display = 'block';
          eventSource.close();
        }
      }
    };

    eventSource.onerror = () => {
      // Polling fallback
      pollStatus(buildId, eventSource);
    };
  }

  async function pollStatus(buildId, eventSource) {
    eventSource.close();
    try {
      const res = await fetch(`/api/build-status/${buildId}`);
      const job = await res.json();
      if (job.status === 'ready') {
        showSuccessDownload(job.result);
      } else if (job.status === 'error') {
        appendTerminalLog(-1, `Build failed: ${job.error}`);
        btnCloseModal.style.display = 'block';
      } else {
        setTimeout(() => pollStatus(buildId, eventSource), 1000);
      }
    } catch (e) {
      btnCloseModal.style.display = 'block';
    }
  }

  function appendTerminalLog(step, message) {
    const line = document.createElement('div');
    line.className = 'terminal-line';
    const tag = step === 100 ? '✅' : step === -1 ? '❌' : `[${step}/9]`;
    line.innerHTML = `<span style="color: ${step === -1 ? '#EF4444' : step === 100 ? '#10B981' : '#3B82F6'}; font-weight: 600;">${tag}</span> <span>${escapeHtml(message)}</span>`;
    terminalBox.appendChild(line);
    terminalBox.scrollTop = terminalBox.scrollHeight;
  }

  let currentResult = null;
  const resApkPath = document.getElementById('resApkPath');
  const btnOpenFolder = document.getElementById('btnOpenFolder');
  const btnCopyLink = document.getElementById('btnCopyLink');
  const btnCopyPath = document.getElementById('btnCopyPath');

  function showSuccessDownload(result) {
    currentResult = result;
    successDownloadBox.style.display = 'block';
    btnCloseModal.style.display = 'block';

    resAppName.textContent = result.appName;
    resPackageName.textContent = result.packageName;
    resFileSize.textContent = result.fileSizeKb + ' KB';
    resSha256.textContent = result.sha256;
    if (resApkPath) resApkPath.textContent = result.apkPath || '';

    btnDownloadApk.href = `/api/download/${result.buildId}/apk`;
    btnDownloadApk.download = result.apkFilename || 'app_production.apk';

    btnDownloadSource.href = `/api/download/${result.buildId}/source`;
    btnDownloadSource.download = `${result.appName}_AndroidStudio_Project.zip`;

    qrCodeImg.src = result.qrDataUrl;
  }

  // Robust Blob File Downloader (Works in all browsers & Electron Webviews)
  window.downloadBlob = async function downloadBlob(url, filename) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('File download failed with status ' + res.status);
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const tempLink = document.createElement('a');
      tempLink.style.display = 'none';
      tempLink.href = blobUrl;
      tempLink.download = filename;
      document.body.appendChild(tempLink);
      tempLink.click();
      setTimeout(() => {
        window.URL.revokeObjectURL(blobUrl);
        tempLink.remove();
      }, 3000);
    } catch (e) {
      console.warn('Blob download failed, falling back to window.location:', e);
      window.location.href = url;
    }
  };

  btnDownloadApk.addEventListener('click', (e) => {
    e.preventDefault();
    if (currentResult && currentResult.buildId) {
      downloadBlob(`/api/download/${currentResult.buildId}/apk`, currentResult.apkFilename || 'app_production.apk');
    } else {
      window.location.href = btnDownloadApk.href;
    }
  });

  btnDownloadSource.addEventListener('click', (e) => {
    e.preventDefault();
    if (currentResult && currentResult.buildId) {
      downloadBlob(`/api/download/${currentResult.buildId}/source`, `${currentResult.appName}_AndroidStudio_Project.zip`);
    } else {
      window.location.href = btnDownloadSource.href;
    }
  });

  if (btnOpenFolder) {
    btnOpenFolder.addEventListener('click', async () => {
      if (!currentResult || !currentResult.buildId) return;
      btnOpenFolder.textContent = '⏳ Opening...';
      try {
        const res = await fetch(`/api/open-folder/${currentResult.buildId}`, { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          btnOpenFolder.innerHTML = '<span>✅</span> Folder Opened!';
        } else {
          alert('Could not open folder on server.');
        }
      } catch (e) {
        alert('Could not trigger explorer: ' + e.message);
      } finally {
        setTimeout(() => {
          btnOpenFolder.innerHTML = '<span>📂</span> Show in Windows Explorer';
        }, 2000);
      }
    });
  }

  if (btnCopyLink) {
    btnCopyLink.addEventListener('click', () => {
      if (!currentResult || !currentResult.buildId) return;
      const fullUrl = window.location.origin + `/api/download/${currentResult.buildId}/apk`;
      navigator.clipboard.writeText(fullUrl).then(() => {
        btnCopyLink.innerHTML = '<span>✅</span> Link Copied!';
        setTimeout(() => {
          btnCopyLink.innerHTML = '<span>📋</span> Copy Direct Download Link';
        }, 2000);
      });
    });
  }

  if (btnCopyPath) {
    btnCopyPath.addEventListener('click', () => {
      if (!currentResult || !currentResult.apkPath) return;
      navigator.clipboard.writeText(currentResult.apkPath).then(() => {
        btnCopyPath.textContent = 'Copied!';
        setTimeout(() => {
          btnCopyPath.textContent = 'Copy Path';
        }, 2000);
      });
    });
  }

  btnCloseModal.addEventListener('click', () => {
    buildModal.classList.remove('active');
  });

  // Recent Builds
  btnRecentBuilds.addEventListener('click', async () => {
    recentModal.classList.add('active');
    recentList.innerHTML = '<div style="color: #94A3B8; text-align: center; padding: 2rem;">Fetching recent builds...</div>';

    try {
      const res = await fetch('/api/history');
      const data = await res.json();
      if (data.history && data.history.length > 0) {
        recentList.innerHTML = data.history.map(item => `
          <div style="background: var(--bg-card); border: 1px solid var(--border-color); border-radius: 8px; padding: 1rem; margin-bottom: 0.75rem; display: flex; align-items: center; justify-content: space-between;">
            <div>
              <div style="font-weight: 700; color: #FFFFFF;">${escapeHtml(item.filename)}</div>
              <div style="font-size: 0.75rem; color: #94A3B8;">${new Date(item.createdAt).toLocaleString()} &bull; ${item.fileSizeKb} KB</div>
            </div>
            <div style="display: flex; gap: 0.5rem;">
              <button type="button" onclick="downloadBlob('/api/download/${item.buildId}/apk', '${escapeHtml(item.filename)}')" class="btn-secondary" style="font-size: 0.8rem; padding: 0.4rem 0.8rem;">
                📥 Download
              </button>
              <button type="button" onclick="fetch('/api/open-folder/${item.buildId}', { method: 'POST' })" class="btn-secondary" style="font-size: 0.8rem; padding: 0.4rem 0.8rem;">
                📂 Folder
              </button>
            </div>
          </div>
        `).join('');
      } else {
        recentList.innerHTML = '<div style="color: #94A3B8; text-align: center; padding: 2rem;">No recent builds found. Generate your first APK above!</div>';
      }
    } catch (e) {
      recentList.innerHTML = '<div style="color: #EF4444; text-align: center; padding: 2rem;">Failed to load history.</div>';
    }
  });

  btnCloseRecentModal.addEventListener('click', () => {
    recentModal.classList.remove('active');
  });

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // Initial trigger
  triggerSplashAnimation();
  updateSimulatorPreview(inputUrl.value);
});

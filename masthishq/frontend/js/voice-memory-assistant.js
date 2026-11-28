/**
 * Masthishq — Dual Microphone Voice Memory System
 * Left: REMEMBER / STORE (Writes to shared object location database)
 * Right: FIND / RETRIEVE (Reads from shared object location database)
 * Pure Vanilla JS, Web Speech API, SpeechSynthesis TTS, Healthcare White/Black theme
 */

const VoiceMemoryAssistant = (() => {
  let activeMic = null; // 'remember' | 'find' | null
  let recognition = null;
  let rememberInterpretedData = null;
  let isEditMode = false;
  let currentFindAnswerText = '';
  let speechRate = 0.9; // 0.9x cadence for cognitive accessibility

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  /**
   * Initialize dual microphone UI into designated container
   */
  function init(containerId = 'voiceMemoryAssistantContainer') {
    const container = document.getElementById(containerId);
    if (!container) return;

    renderDualMicrophoneMarkup(container);
    setupEventListeners();
    refreshLatestLocations();
    refreshLocationHistory();
  }

  /**
   * Render HTML for Dual Microphone System
   */
  function renderDualMicrophoneMarkup(container) {
    const hasSpeech = Boolean(SpeechRecognition);

    container.innerHTML = `
      <div class="voice-memory-assistant-wrapper">
        <!-- Main Top Heading -->
        <div class="voice-assistant-main-header">
          <h2 class="voice-assistant-main-title">Voice Memory Assistant</h2>
          <p class="voice-assistant-main-subtitle">
            Your personal memory companion. Tell me where you keep things, or ask me where you left them.
          </p>
        </div>

        <!-- Dual Microphone Grid -->
        <div class="dual-mic-grid">
          
          <!-- ==============================================================
               LEFT SECTION: REMEMBER (Store & Update Location Memory)
               ============================================================== -->
          <div class="dual-mic-panel panel-remember" id="panelRemember">
            <span class="dual-mic-badge">Store Memory</span>
            <h3 class="dual-mic-title">REMEMBER</h3>
            <div class="dual-mic-subtitle">Tell me where you kept something</div>
            <div class="dual-mic-desc">
              Tell Masthishq where you have kept your belongings to save them in memory.
            </div>

            <!-- Left Microphone Button -->
            <button type="button" class="mic-circle-button" id="btnRememberMic" aria-label="Start remembering object location" title="Click to speak where you kept an item">
              <svg id="iconRememberMic" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
                <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                <line x1="12" y1="19" x2="12" y2="23"/>
                <line x1="8" y1="23" x2="16" y2="23"/>
              </svg>
              <svg id="iconRememberStop" width="22" height="22" viewBox="0 0 24 24" fill="currentColor" style="display: none;">
                <rect x="6" y="6" width="12" height="12" rx="2"/>
              </svg>
            </button>

            <div class="mic-action-label" id="labelRememberAction">START REMEMBERING</div>

            <!-- Left Status Pill -->
            <div class="panel-status-pill" id="statusRememberPill">
              <span class="panel-status-dot"></span>
              <span id="statusRememberText">Ready to Remember</span>
            </div>

            <!-- Left Transcript Preview -->
            <div class="panel-transcript-box" id="transcriptRememberBox">
              <div class="panel-transcript-label">Recognized Speech:</div>
              <div class="panel-transcript-val" id="transcriptRememberText"></div>
            </div>

            <!-- Left Step 7: Confirmation Screen with Edit Capabilities -->
            <div class="remember-confirm-card" id="rememberConfirmCard">
              <div class="confirm-question-banner" id="confirmQuestionBanner">
                Did you keep your item in this location?
              </div>

              <!-- Ambiguity Alert Box (if needed) -->
              <div id="rememberAmbiguityAlert" style="display: none; padding: 6px 10px; background: #FFFBEB; border: 1px solid #FDE68A; border-radius: 4px; font-size: 11px; color: #92400E; margin-bottom: 8px;"></div>

              <div class="confirm-fields-grid">
                <div class="confirm-field-item">
                  <div class="confirm-field-lbl">Object</div>
                  <div class="confirm-field-val" id="valRememberObject">—</div>
                  <input type="text" class="confirm-field-input" id="inputEditObject">
                </div>
                <div class="confirm-field-item">
                  <div class="confirm-field-lbl">Location</div>
                  <div class="confirm-field-val" id="valRememberLocation">—</div>
                  <input type="text" class="confirm-field-input" id="inputEditLocation">
                </div>
                <div class="confirm-field-item">
                  <div class="confirm-field-lbl">Room</div>
                  <div class="confirm-field-val" id="valRememberRoom">—</div>
                  <input type="text" class="confirm-field-input" id="inputEditRoom">
                </div>
                <div class="confirm-field-item">
                  <div class="confirm-field-lbl">Action</div>
                  <div class="confirm-field-val" id="valRememberAction">PLACED</div>
                  <input type="text" class="confirm-field-input" id="inputEditAction" value="PLACED">
                </div>
              </div>

              <!-- Step 7 Buttons: Confirm & Save, Edit, Cancel -->
              <div class="confirm-buttons-row">
                <button type="button" class="btn btn-secondary btn-sm" onclick="VoiceMemoryAssistant.cancelRemember()">
                  Cancel
                </button>
                <button type="button" class="btn btn-outline btn-sm" id="btnToggleEditRemember" onclick="VoiceMemoryAssistant.toggleEditMode()">
                  Edit
                </button>
                <button type="button" class="btn btn-primary btn-sm" id="btnSaveRemember" onclick="VoiceMemoryAssistant.confirmAndSaveRemember()">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
                  Confirm &amp; Save
                </button>
              </div>
            </div>

            <!-- Left Step 9: Saved Successfully Banner -->
            <div class="remember-success-banner" id="rememberSuccessBanner">
              <div style="font-weight: 600; margin-bottom: 2px;">Saved to Database</div>
              <div id="rememberSuccessMsg">Your item location has been saved successfully.</div>
            </div>

            <!-- Left Fallback Text Form -->
            <form class="panel-fallback-form" onsubmit="VoiceMemoryAssistant.handleRememberTextSubmit(event)">
              <input type="text" id="inputRememberFallback" class="panel-fallback-input" placeholder="Or type: 'I kept my glasses on the bedroom table'...">
              <button type="submit" class="btn btn-secondary btn-sm" style="font-size: 11px;">Save</button>
            </form>

            <!-- Quick Left Sample Chips -->
            <div class="panel-sample-chips">
              <button type="button" class="panel-chip-btn" onclick="VoiceMemoryAssistant.simulateRemember('I have kept my glasses on the table')">"Glasses on table"</button>
              <button type="button" class="panel-chip-btn" onclick="VoiceMemoryAssistant.simulateRemember('Bottle is on the table')">"Bottle on table"</button>
              <button type="button" class="panel-chip-btn" onclick="VoiceMemoryAssistant.simulateRemember('I put my medicine inside the kitchen drawer')">"Medicine in kitchen drawer"</button>
              <button type="button" class="panel-chip-btn" onclick="VoiceMemoryAssistant.simulateRemember('My keys are near the television')">"Keys near TV"</button>
            </div>
          </div>


          <!-- ==============================================================
               RIGHT SECTION: FIND (Retrieve Saved Location Memory)
               ============================================================== -->
          <div class="dual-mic-panel panel-find" id="panelFind">
            <span class="dual-mic-badge">Retrieve Memory</span>
            <h3 class="dual-mic-title">FIND</h3>
            <div class="dual-mic-subtitle">Ask me where something is</div>
            <div class="dual-mic-desc">
              Ask Masthishq where your belongings were last recorded in your home.
            </div>

            <!-- Right Microphone Button -->
            <button type="button" class="mic-circle-button" id="btnFindMic" aria-label="Start finding object location" title="Click to ask where an item is">
              <svg id="iconFindMic" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
                <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                <line x1="12" y1="19" x2="12" y2="23"/>
                <line x1="8" y1="23" x2="16" y2="23"/>
              </svg>
              <svg id="iconFindStop" width="22" height="22" viewBox="0 0 24 24" fill="currentColor" style="display: none;">
                <rect x="6" y="6" width="12" height="12" rx="2"/>
              </svg>
            </button>

            <div class="mic-action-label" id="labelFindAction">FIND MY ITEM</div>

            <!-- Right Status Pill -->
            <div class="panel-status-pill" id="statusFindPill">
              <span class="panel-status-dot"></span>
              <span id="statusFindText">Ready to Find</span>
            </div>

            <!-- Right Transcript Preview -->
            <div class="panel-transcript-box" id="transcriptFindBox">
              <div class="panel-transcript-label">Recognized Question:</div>
              <div class="panel-transcript-val" id="transcriptFindText"></div>
            </div>

            <!-- Right Step 8 & 9: Location Retrieval Response Card -->
            <div class="find-result-card" id="findResultCard">
              <div class="find-result-header">
                <span class="find-result-title">Location Memory</span>
                <div class="find-result-speech-controls">
                  <button type="button" class="btn-text" id="btnReplaySpeech" onclick="VoiceMemoryAssistant.replayFindSpeech()" title="Replay spoken response" style="font-size: 11px; color: #1E40AF; padding: 2px 6px;">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
                    Replay Voice
                  </button>
                  <button type="button" class="btn-text" onclick="VoiceMemoryAssistant.stopSpeaking()" title="Stop speaking" style="font-size: 11px; color: #64748B; padding: 2px 4px;">
                    Stop
                  </button>
                </div>
              </div>

              <!-- Written Response Text -->
              <div class="find-result-text" id="findResultText"></div>
              <div class="find-result-meta" id="findResultMeta"></div>

              <!-- Adjustable Speech Speed Options -->
              <div class="tts-controls-bar">
                <span>Speed:</span>
                <button type="button" class="btn-text" onclick="VoiceMemoryAssistant.setSpeechSpeed(0.85)" style="font-size: 10px; font-weight: 600;">Slower (0.85x)</button>
                <span>•</span>
                <button type="button" class="btn-text" onclick="VoiceMemoryAssistant.setSpeechSpeed(1.0)" style="font-size: 10px; font-weight: 600;">Normal (1.0x)</button>
              </div>
            </div>

            <!-- Right Fallback Text Form -->
            <form class="panel-fallback-form" onsubmit="VoiceMemoryAssistant.handleFindTextSubmit(event)">
              <input type="text" id="inputFindFallback" class="panel-fallback-input" placeholder="Or ask: 'Where are my glasses?'...">
              <button type="submit" class="btn btn-secondary btn-sm" style="font-size: 11px;">Find</button>
            </form>

            <!-- Quick Right Sample Chips -->
            <div class="panel-sample-chips">
              <button type="button" class="panel-chip-btn" onclick="VoiceMemoryAssistant.simulateFind('Where are my glasses?')">"Where are my glasses?"</button>
              <button type="button" class="panel-chip-btn" onclick="VoiceMemoryAssistant.simulateFind('Where did I keep my medicine?')">"Where is my medicine?"</button>
              <button type="button" class="panel-chip-btn" onclick="VoiceMemoryAssistant.simulateFind('Where are my keys?')">"Where are my keys?"</button>
              <button type="button" class="panel-chip-btn" onclick="VoiceMemoryAssistant.simulateFind('Where did I put my wallet?')">"Where is my wallet?"</button>
            </div>
          </div>
        </div>

        <!-- ==============================================================
             SHARED DATABASE ENGINE AUDIT: LATEST & LOCATION HISTORY
             ============================================================== -->
        <div class="shared-memory-records-card">
          <div class="shared-tabs-row">
            <button type="button" class="shared-tab-btn active" id="tabSharedLatest" onclick="VoiceMemoryAssistant.switchSharedTab('latest')">
              Active Object Locations (Shared Database)
            </button>
            <button type="button" class="shared-tab-btn" id="tabSharedHistory" onclick="VoiceMemoryAssistant.switchSharedTab('history')">
              Location Audit Trail (Full History)
            </button>
          </div>

          <!-- Active Object Locations Table -->
          <div id="contentSharedLatest" class="shared-table-container">
            <table class="shared-records-table">
              <thead>
                <tr>
                  <th>Object</th>
                  <th>Current Recorded Location</th>
                  <th>Room</th>
                  <th>Source</th>
                  <th>Timestamp</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody id="tbodySharedLatest">
                <tr><td colspan="6" style="text-align: center; color: #94A3B8; padding: 16px;">Loading object records from database...</td></tr>
              </tbody>
            </table>
          </div>

          <!-- Complete Location History Table -->
          <div id="contentSharedHistory" class="shared-table-container" style="display: none;">
            <table class="shared-records-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Object</th>
                  <th>Action</th>
                  <th>Recorded Location</th>
                  <th>Previous Location</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody id="tbodySharedHistory">
                <tr><td colspan="6" style="text-align: center; color: #94A3B8; padding: 16px;">Loading audit trail...</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * Setup click listeners and controls
   */
  function setupEventListeners() {
    const btnRemember = document.getElementById('btnRememberMic');
    if (btnRemember) {
      btnRemember.addEventListener('click', () => toggleMic('remember'));
    }

    const btnFind = document.getElementById('btnFindMic');
    if (btnFind) {
      btnFind.addEventListener('click', () => toggleMic('find'));
    }
  }

  /**
   * Toggle recording for a specific side (Enforcing Mutual Exclusivity)
   */
  function toggleMic(side) {
    if (activeMic === side) {
      stopRecording();
    } else {
      // If the other mic was active, stop it first
      if (activeMic) {
        stopRecording();
      }
      startRecording(side);
    }
  }

  /**
   * Start speech recognition for either 'remember' or 'find'
   */
  function startRecording(side) {
    if (!SpeechRecognition) {
      setPanelStatus(side, 'error', 'Speech recognition unsupported in this browser. Please type below.');
      showToast('Speech recognition unsupported in this browser. You can type in the box below.', 'warning');
      const inputId = side === 'remember' ? 'inputRememberFallback' : 'inputFindFallback';
      const input = document.getElementById(inputId);
      if (input) input.focus();
      return;
    }

    try {
      activeMic = side;
      setMicVisualActive(side, true);

      // Clean preview cards for this side
      if (side === 'remember') {
        hideRememberCards();
        setPanelStatus('remember', 'listening', 'Listening... Tell me where you kept your item.');
        document.getElementById('labelRememberAction').textContent = 'STOP RECORDING';
        const box = document.getElementById('transcriptRememberBox');
        const text = document.getElementById('transcriptRememberText');
        if (box) box.style.display = 'block';
        if (text) text.textContent = 'Listening to your voice...';
      } else {
        hideFindCards();
        setPanelStatus('find', 'listening', 'Listening... What are you looking for?');
        document.getElementById('labelFindAction').textContent = 'STOP RECORDING';
        const box = document.getElementById('transcriptFindBox');
        const text = document.getElementById('transcriptFindText');
        if (box) box.style.display = 'block';
        if (text) text.textContent = 'Listening to your question...';
      }

      recognition = new SpeechRecognition();
      const lang = window.I18n ? I18n.getLanguage() : 'en';
      recognition.lang = lang === 'hi' ? 'hi-IN' : (lang === 'or' ? 'or-IN' : 'en-US');
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onresult = (event) => {
        let interim = '';
        let final = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            final += event.results[i][0].transcript;
          } else {
            interim += event.results[i][0].transcript;
          }
        }

        const displayText = final || interim;
        const textEl = document.getElementById(side === 'remember' ? 'transcriptRememberText' : 'transcriptFindText');
        if (textEl) textEl.textContent = `"${displayText}"`;

        if (final) {
          stopRecording();
          if (side === 'remember') {
            processRememberSpeech(final.trim());
          } else {
            processFindSpeech(final.trim());
          }
        }
      };

      recognition.onerror = (event) => {
        console.error(`Recognition error on ${side}:`, event.error);
        stopRecording();

        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setPanelStatus(side, 'error', 'Microphone access denied. Please allow microphone in browser bar.');
          showToast('Microphone access denied. Please allow microphone permissions.', 'danger');
        } else if (event.error === 'no-speech') {
          setPanelStatus(side, 'idle', side === 'remember' ? 'Ready to Remember' : 'Ready to Find');
        } else {
          setPanelStatus(side, 'error', `Voice error: ${event.error}`);
        }
      };

      recognition.onend = () => {
        if (activeMic === side) {
          stopRecording();
        }
      };

      recognition.start();
    } catch (err) {
      console.error('Failed to start speech recognition:', err);
      setPanelStatus(side, 'error', 'Could not access microphone');
      stopRecording();
    }
  }

  /**
   * Stop active speech recognition safely
   */
  function stopRecording() {
    if (recognition) {
      try { recognition.stop(); } catch (e) {}
      recognition = null;
    }

    if (activeMic === 'remember') {
      setMicVisualActive('remember', false);
      document.getElementById('labelRememberAction').textContent = 'START REMEMBERING';
    } else if (activeMic === 'find') {
      setMicVisualActive('find', false);
      document.getElementById('labelFindAction').textContent = 'FIND MY ITEM';
    }

    activeMic = null;
  }

  /**
   * Process speech transcript for LEFT (Remember)
   */
  async function processRememberSpeech(transcript) {
    if (!transcript) return;

    setPanelStatus('remember', 'processing', 'Interpreting voice memory...');
    const textEl = document.getElementById('transcriptRememberText');
    if (textEl) textEl.textContent = `"${transcript}"`;

    try {
      const lang = window.I18n ? I18n.getLanguage() : 'en';
      const res = await Api.voiceMemory.interpret(transcript, lang);
      const data = res.data;
      rememberInterpretedData = data;

      displayRememberConfirmation(data);
      setPanelStatus('remember', 'idle', 'Please confirm and save');
    } catch (err) {
      console.error('Remember interpretation error:', err);
      setPanelStatus('remember', 'error', 'Failed to interpret speech. Please try again.');
      showToast('Error interpreting memory with AI', 'danger');
    }
  }

  /**
   * Display Step 7 Confirmation screen on Left side
   */
  function displayRememberConfirmation(data) {
    const card = document.getElementById('rememberConfirmCard');
    if (!card) return;

    isEditMode = false;
    toggleEditModeVisuals(false);

    const questionEl = document.getElementById('confirmQuestionBanner');
    const objName = data.object || 'item';
    const locName = data.location || (data.action === 'MISSING' ? 'missing' : 'designated place');
    questionEl.textContent = `Did you keep your ${objName} ${data.room ? `in the ${data.room}` : ''} on the ${locName}?`;

    // Populate display spans
    document.getElementById('valRememberObject').textContent = data.object || 'Unspecified';
    document.getElementById('valRememberLocation').textContent = data.location || (data.action === 'MISSING' ? 'Marked Missing' : 'Unspecified');
    document.getElementById('valRememberRoom').textContent = data.room || 'General';
    document.getElementById('valRememberAction').textContent = data.action || 'PLACED';

    // Populate edit inputs
    document.getElementById('inputEditObject').value = data.object || '';
    document.getElementById('inputEditLocation').value = data.location || '';
    document.getElementById('inputEditRoom').value = data.room || '';
    document.getElementById('inputEditAction').value = data.action || 'PLACED';

    // Ambiguity alert
    const alertBox = document.getElementById('rememberAmbiguityAlert');
    if (data.needs_confirmation && data.clarification_prompt) {
      alertBox.textContent = data.clarification_prompt;
      alertBox.style.display = 'block';
    } else {
      alertBox.style.display = 'none';
    }

    card.style.display = 'block';
    const successBanner = document.getElementById('rememberSuccessBanner');
    if (successBanner) successBanner.style.display = 'none';
  }

  /**
   * Toggle edit mode inputs inside confirmation card
   */
  function toggleEditMode() {
    isEditMode = !isEditMode;
    toggleEditModeVisuals(isEditMode);
  }

  function toggleEditModeVisuals(editing) {
    const editBtn = document.getElementById('btnToggleEditRemember');
    if (editBtn) editBtn.textContent = editing ? 'Done Editing' : 'Edit';

    const fields = ['Object', 'Location', 'Room', 'Action'];
    fields.forEach(f => {
      const valEl = document.getElementById(`valRemember${f}`);
      const inputEl = document.getElementById(`inputEdit${f}`);
      if (valEl && inputEl) {
        valEl.style.display = editing ? 'none' : 'block';
        inputEl.style.display = editing ? 'block' : 'none';
      }
    });
  }

  /**
   * Confirm and Save the Remembered Object to Database
   */
  async function confirmAndSaveRemember() {
    if (!rememberInterpretedData) return;

    // Gather final values (from inputs if edited, or interpreted data)
    const finalObject = isEditMode
      ? document.getElementById('inputEditObject').value.trim()
      : (rememberInterpretedData.object || document.getElementById('inputEditObject').value.trim());

    const finalLocation = isEditMode
      ? document.getElementById('inputEditLocation').value.trim()
      : (rememberInterpretedData.location || document.getElementById('inputEditLocation').value.trim());

    const finalRoom = isEditMode
      ? document.getElementById('inputEditRoom').value.trim()
      : (rememberInterpretedData.room || document.getElementById('inputEditRoom').value.trim());

    const finalAction = isEditMode
      ? document.getElementById('inputEditAction').value.trim()
      : (rememberInterpretedData.action || 'PLACED');

    if (!finalObject) {
      showToast('Please specify the object name', 'warning');
      return;
    }

    if (finalAction !== 'USED' && finalAction !== 'MISSING' && !finalLocation) {
      showToast('Please specify the location', 'warning');
      return;
    }

    setPanelStatus('remember', 'processing', 'Saving to database...');
    const saveBtn = document.getElementById('btnSaveRemember');
    if (saveBtn) saveBtn.disabled = true;

    try {
      const payload = {
        objectName: finalObject,
        location: finalLocation,
        room: finalRoom,
        action: finalAction,
        previousLocation: rememberInterpretedData.previous_location,
        rawTranscript: rememberInterpretedData.raw_transcript,
        confidence: rememberInterpretedData.confidence
      };

      const res = await Api.voiceMemory.store(payload);

      // Hide confirmation card and show Step 9 Success Banner
      const card = document.getElementById('rememberConfirmCard');
      if (card) card.style.display = 'none';

      const successBanner = document.getElementById('rememberSuccessBanner');
      const successMsg = document.getElementById('rememberSuccessMsg');
      if (successBanner && successMsg) {
        successMsg.textContent = `Your ${finalObject} location has been saved successfully in the database.`;
        successBanner.style.display = 'block';
      }

      setPanelStatus('remember', 'success', 'Saved successfully');
      showToast(`Your ${finalObject} location has been saved successfully.`, 'success');

      // Refresh shared database tables immediately
      refreshLatestLocations();
      refreshLocationHistory();

      // Trigger standard objects grid reload if present on objects.html
      if (typeof loadTrackedObjects === 'function') {
        loadTrackedObjects();
      }
    } catch (err) {
      console.error('Save error:', err);
      setPanelStatus('remember', 'error', 'Failed to save location');
      showToast(err.message || 'Error saving to database', 'danger');
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
  }

  /**
   * Cancel remember step
   */
  function cancelRemember() {
    rememberInterpretedData = null;
    hideRememberCards();
    setPanelStatus('remember', 'idle', 'Ready to Remember');
  }

  /**
   * Process question for RIGHT (Find)
   */
  async function processFindSpeech(queryText) {
    if (!queryText) return;

    setPanelStatus('find', 'processing', 'Searching your records...');
    const textEl = document.getElementById('transcriptFindText');
    if (textEl) textEl.textContent = `"${queryText}"`;

    try {
      const lang = window.I18n ? I18n.getLanguage() : 'en';
      const res = await Api.voiceMemory.query(queryText, lang);
      const data = res.data;

      currentFindAnswerText = data.response;
      displayFindResult(data);
      setPanelStatus('find', 'success', 'Location retrieved');

      // Step 10: Speak response aloud via SpeechSynthesis
      speakResponseAloud(data.response);
    } catch (err) {
      console.error('Find query error:', err);
      setPanelStatus('find', 'error', 'Error searching location records');
      showToast('Error retrieving object location', 'danger');
    }
  }

  /**
   * Display Step 8 & 9 Find response card
   */
  function displayFindResult(data) {
    const card = document.getElementById('findResultCard');
    if (!card) return;

    const textEl = document.getElementById('findResultText');
    const metaEl = document.getElementById('findResultMeta');

    textEl.textContent = data.response;

    if (data.found && data.location) {
      metaEl.textContent = `Recorded Location: ${data.location}${data.room ? ` • Room: ${data.room}` : ''} • Status: ${data.is_old ? 'Last Recorded' : 'Current'}`;
    } else {
      metaEl.textContent = 'Status: Not Recorded Yet';
    }

    card.style.display = 'block';
  }

  /**
   * Speak response aloud using browser SpeechSynthesis API
   */
  function speakResponseAloud(text) {
    if (!('speechSynthesis' in window) || !text) return;

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = speechRate;
      utterance.pitch = 1.0;

      const lang = window.I18n ? I18n.getLanguage() : 'en';
      utterance.lang = lang === 'hi' ? 'hi-IN' : (lang === 'or' ? 'or-IN' : 'en-US');

      setPanelStatus('find', 'processing', 'Speaking response aloud...');

      utterance.onend = () => {
        setPanelStatus('find', 'idle', 'Ready to Find');
      };

      utterance.onerror = () => {
        setPanelStatus('find', 'idle', 'Ready to Find');
      };

      window.speechSynthesis.speak(utterance);
    } catch (err) {
      console.warn('SpeechSynthesis error:', err);
    }
  }

  function replayFindSpeech() {
    if (currentFindAnswerText) {
      speakResponseAloud(currentFindAnswerText);
    }
  }

  function stopSpeaking() {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPanelStatus('find', 'idle', 'Ready to Find');
  }

  function setSpeechSpeed(rate) {
    speechRate = rate;
    showToast(`Speech cadence set to ${rate}x`, 'info');
    if (currentFindAnswerText) {
      speakResponseAloud(currentFindAnswerText);
    }
  }

  /**
   * Fallback text handlers
   */
  function handleRememberTextSubmit(e) {
    if (e) e.preventDefault();
    const input = document.getElementById('inputRememberFallback');
    if (!input || !input.value.trim()) return;

    const text = input.value.trim();
    input.value = '';

    const box = document.getElementById('transcriptRememberBox');
    const textEl = document.getElementById('transcriptRememberText');
    if (box) box.style.display = 'block';
    if (textEl) textEl.textContent = `"${text}"`;

    processRememberSpeech(text);
  }

  function handleFindTextSubmit(e) {
    if (e) e.preventDefault();
    const input = document.getElementById('inputFindFallback');
    if (!input || !input.value.trim()) return;

    const text = input.value.trim();
    input.value = '';

    const box = document.getElementById('transcriptFindBox');
    const textEl = document.getElementById('transcriptFindText');
    if (box) box.style.display = 'block';
    if (textEl) textEl.textContent = `"${text}"`;

    processFindSpeech(text);
  }

  function simulateRemember(phrase) {
    const box = document.getElementById('transcriptRememberBox');
    const textEl = document.getElementById('transcriptRememberText');
    if (box) box.style.display = 'block';
    if (textEl) textEl.textContent = `"${phrase}"`;

    processRememberSpeech(phrase);
  }

  function simulateFind(phrase) {
    const box = document.getElementById('transcriptFindBox');
    const textEl = document.getElementById('transcriptFindText');
    if (box) box.style.display = 'block';
    if (textEl) textEl.textContent = `"${phrase}"`;

    processFindSpeech(phrase);
  }

  /**
   * Refresh Shared Active Object Locations Table (Read from SQLite DB)
   */
  async function refreshLatestLocations() {
    const tbody = document.getElementById('tbodySharedLatest');
    if (!tbody) return;

    try {
      const res = await Api.voiceMemory.getLatest();
      const list = res.data || [];

      if (list.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="6" style="text-align: center; color: #94A3B8; padding: 20px;">
              No object locations recorded yet. Click the Remember microphone to store your first item.
            </td>
          </tr>
        `;
        return;
      }

      tbody.innerHTML = list.map(item => {
        const timeFormatted = formatDate(item.timestamp);
        const isMissing = item.action === 'MISSING' || item.verification_status === 'outdated';
        const badgeClass = isMissing ? 'badge-pending' : 'badge-verified';
        const badgeText = isMissing ? 'Missing' : 'Recorded';

        return `
          <tr>
            <td style="font-weight: 600; color: #111111;">${escapeHtml(item.object_name)}</td>
            <td style="color: #2563EB; font-weight: 600;">${escapeHtml(item.location || 'Unknown')}</td>
            <td>${escapeHtml(item.room || '—')}</td>
            <td><span class="badge badge-neutral" style="font-size: 10px;">${escapeHtml(item.update_source || 'voice')}</span></td>
            <td style="color: #64748B; font-size: 11px;">${escapeHtml(timeFormatted)}</td>
            <td><span class="badge ${badgeClass}" style="font-size: 10px;">${badgeText}</span></td>
          </tr>
        `;
      }).join('');
    } catch (err) {
      console.error('refreshLatestLocations error:', err);
    }
  }

  /**
   * Refresh Shared Location Audit History Table (Read from SQLite DB)
   */
  async function refreshLocationHistory() {
    const tbody = document.getElementById('tbodySharedHistory');
    if (!tbody) return;

    try {
      const res = await Api.voiceMemory.getHistory(null, 30);
      const list = res.data || [];

      if (list.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="6" style="text-align: center; color: #94A3B8; padding: 20px;">
              No location audit history recorded yet.
            </td>
          </tr>
        `;
        return;
      }

      tbody.innerHTML = list.map(item => {
        const timeFormatted = formatDate(item.timestamp);
        return `
          <tr>
            <td style="color: #64748B; font-size: 11px;">${escapeHtml(timeFormatted)}</td>
            <td style="font-weight: 600; color: #111111;">${escapeHtml(item.object_name)}</td>
            <td><span class="badge badge-neutral" style="font-size: 10px;">${escapeHtml(item.action || 'PLACED')}</span></td>
            <td>${escapeHtml(item.location || '—')}${item.room ? ` (${escapeHtml(item.room)})` : ''}</td>
            <td style="color: #64748B;">${escapeHtml(item.previous_location || '—')}</td>
            <td><span class="badge badge-neutral" style="font-size: 10px;">${escapeHtml(item.update_source || 'voice')}</span></td>
          </tr>
        `;
      }).join('');
    } catch (err) {
      console.error('refreshLocationHistory error:', err);
    }
  }

  function switchSharedTab(tabKey) {
    const tabLatest = document.getElementById('tabSharedLatest');
    const tabHist = document.getElementById('tabSharedHistory');
    const contLatest = document.getElementById('contentSharedLatest');
    const contHist = document.getElementById('contentSharedHistory');

    if (tabKey === 'latest') {
      if (tabLatest) tabLatest.classList.add('active');
      if (tabHist) tabHist.classList.remove('active');
      if (contLatest) contLatest.style.display = 'block';
      if (contHist) contHist.style.display = 'none';
      refreshLatestLocations();
    } else {
      if (tabLatest) tabLatest.classList.remove('active');
      if (tabHist) tabHist.classList.add('active');
      if (contLatest) contLatest.style.display = 'none';
      if (contHist) contHist.style.display = 'block';
      refreshLocationHistory();
    }
  }

  function setPanelStatus(side, statusState, message) {
    const pill = document.getElementById(side === 'remember' ? 'statusRememberPill' : 'statusFindPill');
    const text = document.getElementById(side === 'remember' ? 'statusRememberText' : 'statusFindText');
    if (pill) {
      pill.className = `panel-status-pill state-${statusState}`;
    }
    if (text) {
      text.textContent = message;
    }
  }

  function setMicVisualActive(side, active) {
    const btn = document.getElementById(side === 'remember' ? 'btnRememberMic' : 'btnFindMic');
    const iconMic = document.getElementById(side === 'remember' ? 'iconRememberMic' : 'iconFindMic');
    const iconStop = document.getElementById(side === 'remember' ? 'iconRememberStop' : 'iconFindStop');

    if (btn) {
      if (active) {
        btn.classList.add('is-recording');
        if (iconMic) iconMic.style.display = 'none';
        if (iconStop) iconStop.style.display = 'block';
      } else {
        btn.classList.remove('is-recording');
        if (iconMic) iconMic.style.display = 'block';
        if (iconStop) iconStop.style.display = 'none';
      }
    }
  }

  function hideRememberCards() {
    const confirmCard = document.getElementById('rememberConfirmCard');
    const successBanner = document.getElementById('rememberSuccessBanner');
    if (confirmCard) confirmCard.style.display = 'none';
    if (successBanner) successBanner.style.display = 'none';
  }

  function hideFindCards() {
    const findCard = document.getElementById('findResultCard');
    if (findCard) findCard.style.display = 'none';
  }

  function formatDate(d) {
    if (!d) return '—';
    try {
      const date = new Date(d);
      if (isNaN(date.getTime())) return d;
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' +
             date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    } catch (e) {
      return d;
    }
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  return {
    init,
    toggleMic,
    confirmAndSaveRemember,
    cancelRemember,
    toggleEditMode,
    handleRememberTextSubmit,
    handleFindTextSubmit,
    simulateRemember,
    simulateFind,
    replayFindSpeech,
    stopSpeaking,
    setSpeechSpeed,
    switchSharedTab,
    refreshLatestLocations,
    refreshLocationHistory
  };
})();

window.VoiceMemoryAssistant = VoiceMemoryAssistant;

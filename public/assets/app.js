
(() => {
  "use strict";

  // ========= Helpers =========
  const $ = (sel, root=document) => root.querySelector(sel);
  const $$ = (sel, root=document) => Array.from(root.querySelectorAll(sel));
  const esc = (s="") => String(s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);
  const nowISO = () => new Date().toISOString();
  const fmtDT = (iso) => {
    try{
      const d = new Date(iso);
      return d.toLocaleString('en-GB', { hour12:true });
    }catch{ return iso; }
  };

  // ========= Storage =========
  const KEYS = {
    users: "hi_users_v2",
    session: "hi_session_v2",
    schema: "hi_schema_v2",
    candidates: "hi_candidates_v2",
    audit: "hi_audit_v2",
  };

  const load = (k, fallback) => {
    try{
      const raw = localStorage.getItem(k);
      if(!raw) return fallback;
      return JSON.parse(raw);
    }catch{
      return fallback;
    }
  };
  const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  // ========= Roles =========
  const Roles = {
    SUPER: "super",
    ADMIN: "admin",     // الإدارة (مثل Super Admin)
    TRAINER: "trainer", // مدرب
    READER: "reader",   // قارئ
  };
  const roleLabel = (r) => ({
    [Roles.SUPER]: "Super Admin",
    [Roles.ADMIN]: "مدير متقدم",
    [Roles.TRAINER]: "مراجع",
    [Roles.READER]: "قارئ",
  }[r] || r);

  const canAdmin = (u) => u && (u.role === Roles.SUPER || u.role === Roles.ADMIN);
  const canTrainer = (u) => u && (u.role === Roles.TRAINER);
  const canEditInterview = (u) => u && (canAdmin(u) || canTrainer(u));
  const canView = (u) => !!u;

  // ========= Default Schema =========
  const defaultSchema = () => ({
    version: 1,
    baseFields: [
      { key: "name", label: "الاسم", type: "text" },
      { key: "nid", label: "الرقم الوطني", type: "text" },
      { key: "age", label: "العمر", type: "text" },
      { key: "interviewer", label: "المقابل", type: "text", readonly: true },
      { key: "mic", label: "جودة المايك", type: "select", options: ["0","1","2"] },
      { key: "hours", label: "عدد ساعات التواجد", type: "text", placeholder: "مثال: 5 ساعات" },
      { key: "prevJob", label: "وظيفة سابقة", type: "select", options: [
        "وظيفة سابقة","عاطل","كهرب","تكسي","قمامه","سطحه","عدل","شرطه","مطعم","ورشه","منجم","تدوير","خياطه"
      ]},
      { key: "criminal", label: "سجل إجرامي", type: "select", options: ["0","1","2"] },
      { key: "exp", label: "خبرة بالمجال", type: "select", options: ["0","1","2"] },
      { key: "license", label: "رخصة", type: "select", options: ["0","1","2"] },
      { key: "tattoo", label: "وشوم", type: "select", options: ["0","1","2"] },
      { key: "policeIntent", label: "نية الذهاب للشرطة", type: "select", options: ["0","1","2"] },
      { key: "noc", label: "شهادة عدم ممانعة", type: "select", options: ["0","1","2"] },
      { key: "exMedic", label: "مسعف سابق", type: "select", options: ["0","1","2"] },
      { key: "features", label: "المميزات", type: "textarea" },
      { key: "notes", label: "الملاحظات", type: "textarea" },
    ],
    score: {
      questions: [
        { n: 1, label: "السؤال 1 (درجتين)", weight: 2 },
        { n: 2, label: "السؤال 2 (درجة واحدة)", weight: 1 },
        { n: 3, label: "السؤال 3 (درجة واحدة)", weight: 1 },
        { n: 4, label: "السؤال 4 (درجة واحدة)", weight: 1 },
        { n: 5, label: "السؤال 5 (درجة واحدة)", weight: 1 },
        { n: 6, label: "السؤال 6 (درجة واحدة)", weight: 1 },
        { n: 7, label: "السؤال 7 (درجتين)", weight: 2 },
        { n: 8, label: "السؤال 8 (درجة واحدة)", weight: 1 },
      ],
      values: ["0","1","2"], // 0/1/2 => أحمر/أصفر/أخضر
    },
    settings: {
      desktopPhotoSplit: true,
    }
  });

  // ========= Seed =========
  function ensureSeed(){
    const users = load(KEYS.users, null);
    if(!users || !Array.isArray(users) || users.length === 0){
      const seedUsers = [
        { id: uid(), username: "admin", password: "admin", role: Roles.SUPER, online: false, lastSeen: null },
      ];
      save(KEYS.users, seedUsers);
    }
    const schema = load(KEYS.schema, null);
    if(!schema) save(KEYS.schema, defaultSchema());
    const candidates = load(KEYS.candidates, null);
    if(!candidates) save(KEYS.candidates, []);
    const audit = load(KEYS.audit, null);
    if(!audit) save(KEYS.audit, []);
  }

  // ========= Audit =========
  function auditLog(actor, action, targetName, details={}){
    const list = load(KEYS.audit, []);
    list.unshift({
      id: uid(),
      at: nowISO(),
      actor: actor?.username || "system",
      actorRole: actor?.role || "",
      action,
      target: targetName || "",
      details,
    });
    save(KEYS.audit, list.slice(0, 5000));
  }

  // ========= Session / Online =========
  function getSession(){
    return load(KEYS.session, null);
  }
  function setSession(sess){
    save(KEYS.session, sess);
  }
  function clearSession(){
    localStorage.removeItem(KEYS.session);
  }
  function currentUser(){
    const sess = getSession();
    if(!sess?.userId) return null;
    const users = load(KEYS.users, []);
    return users.find(u => u.id === sess.userId) || null;
  }
  function setOnline(userId, online){
    const users = load(KEYS.users, []);
    const u = users.find(x => x.id === userId);
    if(!u) return;
    u.online = !!online;
    u.lastSeen = nowISO();
    save(KEYS.users, users);
  }

  // ========= UI =========
  function toast(msg, kind="info", actions=null, timeout=1800){
    const root = $("#toastRoot");
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `<div><b>${esc(msg)}</b><div><small>${kind==="info"?"":esc(kind)}</small></div></div><div class="toastActions"></div>`;
    const act = el.querySelector(".toastActions");
    if(actions && Array.isArray(actions)){
      for(const a of actions){
        const b = document.createElement("button");
        b.className = "btn " + (a.variant||"");
        b.textContent = a.label;
        b.onclick = () => { try{ a.onClick?.(); } finally { el.remove(); } };
        act.appendChild(b);
      }
    }else{
      const b = document.createElement("button");
      b.className = "btn";
      b.textContent = "إغلاق";
      b.onclick = () => el.remove();
      act.appendChild(b);
    }
    root.appendChild(el);
    if(timeout){
      setTimeout(() => { if(el.isConnected) el.remove(); }, timeout);
    }
  }

  function confirmDialog(title, body, onYes){
    toast(title, "confirm", [
      { label: "نعم", variant:"primary", onClick: onYes },
      { label: "لا", variant:"", onClick: ()=>{} },
    ], 8000);
  }

  // ========= Router / Render =========
  const Pages = {
    LOGIN: "login",
    DASH: "dash",
    INTERVIEW: "interview",
    ADMIN: "admin",
    CONTROL: "control",
    AUDIT: "audit",
  };

  function layout(user, active, contentHtml){
    const showAdminTabs = canAdmin(user);
    const showControl = canAdmin(user);
    const showAudit = canAdmin(user);
    const showInterview = canView(user);
    const showDash = canView(user);

    return `
      <div class="topbar">
        <div class="brand">
          <img src="assets/icon.svg" alt="" width="26" height="26" />
          <div>
            <div>مقابلات الصحة</div>
            <small>مستشفى ريسبكت</small>
          </div>
        </div>
        <div class="userChip">
          <div class="badgeDot" title="${user?.online ? "Online" : "Offline"}"></div>
          <div class="meta">
            <b>${esc(user?.username || "-")}</b>
            <span>${esc(roleLabel(user?.role || ""))}${user?.online ? " • أونلاين" : " • أوفلاين"}</span>
          </div>
        </div>
      </div>

      <div class="container">
        <div class="grid">
          <div class="sidebar">
            ${showDash ? navBtn("📋","لوحة التحكم", Pages.DASH, active) : ""}
            ${showInterview ? navBtn("👤","المقابلة", Pages.INTERVIEW, active) : ""}
            ${showAdminTabs ? navBtn("⚙️","الإدارة", Pages.ADMIN, active) : ""}
            ${showControl ? navBtn("🧩","التحكم", Pages.CONTROL, active) : ""}
            ${showAudit ? navBtn("🕵️","مراقبة", Pages.AUDIT, active) : ""}
            ${navBtn("🚪","تسجيل خروج", "logout", active, true)}
          </div>
          <div>
            ${contentHtml}
          </div>
        </div>
      </div>

      ${modalShell()}
    `;
  }

  function navBtn(icon, label, page, active, danger=false){
    const isActive = active === page;
    return `
      <button class="navBtn ${danger?'danger':''}" data-action="nav" data-page="${esc(page)}" data-active="${isActive?1:0}">
        <span class="left"><span class="icon">${icon}</span> <span>${esc(label)}</span></span>
        <span style="color:var(--muted)">›</span>
      </button>
    `;
  }

  function modalShell(){
    return `
      <div class="modalOverlay" id="modalOverlay" data-open="0">
        <div class="modal" role="dialog" aria-modal="true">
          <div class="modalHd">
            <b id="modalTitle">—</b>
            <button class="btn closeX" data-action="modalClose">✕</button>
          </div>
          <div class="cardBd" id="modalBody"></div>
        </div>
      </div>
    `;
  }

  function openModal(title, bodyHtml){
    $("#modalTitle").textContent = title;
    $("#modalBody").innerHTML = bodyHtml;
    $("#modalOverlay").setAttribute("data-open","1");
  }
  function closeModal(){
    $("#modalOverlay").setAttribute("data-open","0");
    $("#modalBody").innerHTML = "";
  }

  // ========= Pages =========
  function render(){
    ensureSeed();
    const user = currentUser();
    const state = load("hi_nav_state_v2", { page: user ? Pages.DASH : Pages.LOGIN });
    const page = state.page;

    const root = $("#app");
    if(!user){
      root.innerHTML = renderLogin();
      return;
    }

    if(page === "logout"){
      doLogout();
      return;
    }

    let content = "";
    if(page === Pages.DASH) content = renderDash(user);
    else if(page === Pages.INTERVIEW) content = renderInterview(user);
    else if(page === Pages.ADMIN) content = renderAdmin(user);
    else if(page === Pages.CONTROL) content = renderControl(user);
    else if(page === Pages.AUDIT) content = renderAudit(user);
    else content = renderDash(user);

    root.innerHTML = layout(user, page, content);
  }

  function renderLogin(){
    return `
      <div class="topbar">
        <div class="brand">
          <img src="assets/icon.svg" alt="" width="26" height="26" />
          <div>
            <div>مقابلات الصحة</div>
            <small>مستشفى ريسبكت</small>
          </div>
        </div>
        <div style="color:var(--muted)">تسجيل الدخول</div>
      </div>

      <div class="container">
        <div class="card">
          <div class="cardHd">
            <div>
              <h2>بدء تسجيل الدخول</h2>
              <p>ادخل بيانات الدخول الخاصة بك.</p>
            </div>
          </div>
          <div class="cardBd">
            <div class="row">
              <div class="col">
                <label>اسم المستخدم</label>
                <input id="loginUser" autocomplete="username" />
              </div>
              <div class="col">
                <label>كلمة المرور</label>
                <input id="loginPass" type="password" autocomplete="current-password" />
              </div>
            </div>
            <div style="margin-top:12px; display:flex; gap:10px; justify-content:flex-end">
              <button class="btn primary" data-action="login">دخول</button>
            </div>
            <p style="margin-top:10px; color:var(--muted); font-size:12px"></p>
          </div>
        </div>
      </div>

      ${modalShell()}
    `;
  }

  function renderDash(user){
    const candidates = load(KEYS.candidates, []);
    const last = candidates[0];
    return `
      <div class="card">
        <div class="cardHd">
          <div>
            <h2>لوحة التحكم</h2>
            <p>إدارة المرشحين بسرعة وسلاسة.</p>
          </div>
          <button class="btn primary" data-action="candidateAddOpen">➕ إضافة مرشح</button>
        </div>
        <div class="cardBd">
          <div class="row">
            <div class="col">
              <div class="card" style="padding:14px">
                <b>عدد المرشحين</b>
                <div style="font-size:34px; margin-top:8px">${candidates.length}</div>
              </div>
            </div>
            <div class="col">
              <div class="card" style="padding:14px">
                <b>آخر مرشح</b>
                <div style="margin-top:8px; color:var(--muted)">${last ? esc(last.name||"—") : "—"}</div>
              </div>
            </div>
          </div>
          <div style="margin-top:14px" class="row">
            <button class="btn" data-action="nav" data-page="${Pages.INTERVIEW}">فتح صفحة المقابلة</button>
            ${canAdmin(user) ? `<button class="btn" data-action="nav" data-page="${Pages.CONTROL}">فتح التحكم</button>` : ""}
            ${canAdmin(user) ? `<button class="btn" data-action="nav" data-page="${Pages.ADMIN}">فتح الإدارة</button>` : ""}
          </div>
        </div>
      </div>
    `;
  }

  // Candidate list with pagination
  
function renderInterview(user){
    const candidates = load(KEYS.candidates, []);
    const pageState = load("hi_interview_page_v2", { page:1, per:10 });
    const page = Math.max(1, pageState.page || 1);
    const per = pageState.per || 10;
    const totalPages = Math.max(1, Math.ceil(candidates.length / per));
    const pageClamped = Math.min(page, totalPages);
    if(pageClamped !== page) save("hi_interview_page_v2", { ...pageState, page: pageClamped });

    const slice = candidates.slice((pageClamped-1)*per, pageClamped*per);

    const cards = slice.map(c => {
      const status = statusLabel(c.status);
      const stClass = c.status==="accepted" ? "st-acc" : c.status==="rejected" ? "st-rej" : "st-pend";
      return `
        <div class="candCard" role="button" tabindex="0" data-action="candidateView" data-id="${c.id}">
          <div class="ccTop">
            <div class="ccName">${esc(c.name||"—")}</div>
            <div class="ccStatus ${stClass}">${status}</div>
          </div>
          <div class="ccMeta">
            <div><span>الرقم الوطني:</span> ${esc(c.nid||"—")}</div>
            <div><span>العمر:</span> ${esc(c.age||"—")}</div>
            <div><span>المقابل:</span> ${esc(c.interviewer||"—")}</div>
          </div>
          <div class="ccActions">
            <button class="btn" data-action="candidateView" data-id="${esc(c.id)}">عرض التفاصيل</button>
            ${canEditInterview(user) ? `<button class="btn danger" data-action="candidateDelete" data-id="${esc(c.id)}">حذف</button>` : ""}
          </div>
        </div>
      `;
    }).join("");

    const pagerBtns = [];
    for(let i=1;i<=totalPages;i++){
      pagerBtns.push(`<button class="btn pageBtn ${i===pageClamped?'primary':''}" data-action="pageSet" data-page="${i}">${i}</button>`);
    }

    return `
      <div class="card">
        <div class="cardHd">
          <div>
            <div class="title">قائمة المرشحين</div>
            <div class="sub">عرض على شكل بطاقات — بدون سكرول</div>
          </div>
          <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:flex-end">
            ${canEditInterview(user) ? `<button class="btn primary" data-action="candidateAdd">+ إضافة مرشح</button>` : ""}
          </div>
        </div>
        <div class="cardBd">
          <div class="cardsGrid">
            ${cards || `<div class="muted">لا يوجد مرشحين.</div>`}
          </div>
          <div class="pager">
            ${pagerBtns.join("")}
          </div>
        </div>
      </div>
    `;
  }


  function statusLabel(s){
    if(s==="accepted") return "مقبول";
    if(s==="rejected") return "مرفوض";
    return "قيد المراجعة";
  }

  function renderAdmin(user){
    if(!canAdmin(user)){
      return `<div class="card"><div class="cardBd" style="color:var(--muted)">غير مصرح.</div></div>`;
    }
    const users = load(KEYS.users, []);
    const rows = users.map(u => `
      <tr>
        <td>${esc(u.username)}</td>
        <td>${esc(roleLabel(u.role))}</td>
        <td>${u.online ? `<span style="color:var(--good)">أونلاين</span>` : `<span style="color:var(--muted)">أوفلاين</span>`}</td>
        <td style="display:flex; gap:8px; justify-content:flex-end; flex-wrap:wrap">
          ${u.role===Roles.SUPER ? `<span style="color:var(--muted);font-size:12px">—</span>` : `
            <button class="btn" data-action="userEdit" data-id="${esc(u.id)}">تعديل</button>
            <button class="btn danger" data-action="userDelete" data-id="${esc(u.id)}">حذف</button>
          `}
        </td>
      </tr>
    `).join("");

    return `
      <div class="card">
        <div class="cardHd">
          <div>
            <h2>نظام إدارة الأدمن والصلاحيات</h2>
            <p>الإدارة و Super Admin لديهم نفس الصلاحيات.</p>
          </div>
        </div>
        <div class="cardBd">
          <div class="row">
            <div class="col">
              <label>اسم المستخدم</label>
              <input id="newUsername" placeholder="مثال: user1" />
            </div>
            <div class="col">
              <label>كلمة المرور</label>
              <input id="newPassword" type="password" placeholder="••••••" />
            </div>
            <div class="col">
              <label>الدور</label>
              <select id="newRole">
                <option value="${Roles.ADMIN}">مدير متقدم</option>
              <option value="${Roles.TRAINER}">مراجع</option>
              <option value="${Roles.READER}">قارئ</option>
              </select>
            </div>
          </div>
          <div style="margin-top:10px; display:flex; justify-content:flex-end">
            <button class="btn primary" data-action="userAdd">إضافة مستخدم</button>
          </div>

          <div style="margin-top:14px; overflow:auto">
            <table class="table">
              <thead>
                <tr>
                  <th>اسم المستخدم</th>
                  <th>الدور</th>
                  <th>الحالة</th>
                  <th style="text-align:left">إجراءات</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  function renderControl(user){
    if(!canAdmin(user)){
      return `<div class="card"><div class="cardBd" style="color:var(--muted)">غير مصرح.</div></div>`;
    }
    const schema = load(KEYS.schema, defaultSchema());

    const rows = schema.baseFields.map(f => `
      <tr>
        <td>${esc(f.label)}</td>
        <td>${esc(typeLabel(f.type))}</td>
        <td>${f.type==="select" ? `${(f.options||[]).length} خيار` : "—"}</td>
        <td style="display:flex; gap:8px; justify-content:flex-end; flex-wrap:wrap">
          <button class="btn" data-action="fieldEdit" data-key="${esc(f.key)}">تعديل</button>
          ${f.readonly ? `<span style="color:var(--muted);font-size:12px">—</span>` : `<button class="btn danger" data-action="fieldDelete" data-key="${esc(f.key)}">حذف</button>`}
        </td>
      </tr>
    `).join("");

    return `
      <div class="card">
        <div class="cardHd">
          <div>
            <h2>التحكم في أسئلة/خيارات المقابلة</h2>
            <p>أي تعديل/إضافة هنا يظهر مباشرة في المقابلة.</p>
          </div>
          <button class="btn primary" data-action="fieldNew">➕ إضافة حقل</button>
        </div>
        <div class="cardBd" style="overflow:auto">
          <table class="table">
            <thead>
              <tr>
                <th>اسم الحقل</th>
                <th>النوع</th>
                <th>خيارات</th>
                <th style="text-align:left">إجراءات</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderAudit(user){
    if(!canAdmin(user)){
      return `<div class="card"><div class="cardBd" style="color:var(--muted)">غير مصرح.</div></div>`;
    }
    const items = load(KEYS.audit, []);
    const rows = items.slice(0, 200).map(a => `
      <tr>
        <td>${esc(fmtDT(a.at))}</td>
        <td>${esc(a.actor)} <span style="color:var(--muted);font-size:12px">(${esc(roleLabel(a.actorRole))})</span></td>
        <td>${esc(a.action)}</td>
        <td>${esc(a.target || "—")}</td>
        <td style="text-align:left">
          <button class="btn" data-action="auditView" data-id="${esc(a.id)}">تفاصيل</button>
        </td>
      </tr>
    `).join("");

    return `
      <div class="card">
        <div class="cardHd">
          <div>
            <h2>مراقبة (سجل التغييرات)</h2>
            <p>يسجل من أضاف/عدل/حذف + الوقت والتاريخ + التفاصيل.</p>
          </div>
        </div>
        <div class="cardBd" style="overflow:auto">
          <table class="table">
            <thead>
              <tr>
                <th>الوقت</th>
                <th>من</th>
                <th>الإجراء</th>
                <th>المستهدف</th>
                <th style="text-align:left">—</th>
              </tr>
            </thead>
            <tbody>${rows || `<tr><td colspan="5" style="text-align:center;color:var(--muted)">لا يوجد سجل بعد</td></tr>`}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  // ========= Candidate detail modal =========
  function candidateDetailModal(user, candId, override){
    const candidates = load(KEYS.candidates, []);
    const isNew = !!(override && override.__new);
    const c = isNew ? ({
        id: "__new__",
        name: "",
        nationalId: "",
        age: "",
        interviewer: user.username,
        status: "pending",
        scores: defaultScores(),
        answers: {},
        features: "",
        notes: "",
        previousParamedic: "",
        certificateNoObjection: "",
        micQuality: "",
        hours: "",
        photo: null,
        createdAt: Date.now(),
        updatedAt: Date.now()
    }) : candidates.find(x => x.id === candId);
    if(!c){ toast("المرشح غير موجود"); return; }
    const schema = load(KEYS.schema, defaultSchema());
    const editable = canEditInterview(user);
    const isTrainerUser = canTrainer(user);

    // status options
    const statusOptions = isTrainerUser
      ? `<option value="pending">قيد المراجعة</option>`
      : `
        <option value="pending" ${c.status==="pending"?"selected":""}>قيد المراجعة</option>
        <option value="accepted" ${c.status==="accepted"?"selected":""}>مقبول</option>
        <option value="rejected" ${c.status==="rejected"?"selected":""}>مرفوض</option>
      `;

    const fieldsHtml = schema.baseFields.map(f => {
      const v = (c[f.key] ?? "");
      const ro = f.readonly ? "disabled" : (editable ? "" : "disabled");
      // interviewer field always = current user
      const value = f.key === "interviewer" ? (c.interviewer || user.username) : v;

      if(f.type === "textarea"){
        return `<div class="col">
          <label>${esc(f.label)} :</label>
          <textarea data-field="${esc(f.key)}" ${ro}>${esc(value)}</textarea>
        </div>`;
      }
      if(f.type === "select"){
        const opts = (f.options||[]).map(o => `<option value="${esc(o)}" ${String(value)===String(o)?"selected":""}>${esc(o)}</option>`).join("");
        return `<div class="col">
          <label>${esc(f.label)} :</label>
          <select data-field="${esc(f.key)}" class="${scoreClassForKey(f.key, value)}" ${ro}>${opts}</select>
        </div>`;
      }
      return `<div class="col">
        <label>${esc(f.label)} :</label>
        <input data-field="${esc(f.key)}" value="${esc(value)}" placeholder="${esc(f.placeholder||"")}" ${ro} />
      </div>`;
    }).join("");

    // scores
    c.scores = c.scores || {};
    const scoreCards = schema.score.questions.map(q => {
      const val = String(c.scores[q.n] ?? "0");
      const dis = editable ? "" : "disabled";
      const opts = schema.score.values.map(v => `<option value="${v}" ${v===val?"selected":""}>${v}</option>`).join("");
      return `
        <div class="scoreCard">
          <h4>${esc(q.label)}</h4>
          <select data-score="${q.n}" class="scoreSel ${scoreClass(val)}" ${dis}>${opts}</select>
        </div>
      `;
    }).join("");

    const total = computeTotal(schema, c);
    const splitClass = (schema.settings?.desktopPhotoSplit && (c.photo || editable)) ? "hasPhoto" : "";
    const photoHtml = `
      <div class="photoBox">
        <div class="phd">
          <b>صورة المرشح</b>
          ${editable ? `<span style="color:var(--muted);font-size:12px">رفع أو لصق (Ctrl+V)</span>` : ``}
        </div>
        <div class="photoArea" id="photoArea">
          ${c.photo ? `<img src="${esc(c.photo)}" alt="photo" />` : `<div>لا توجد صورة</div>`}
        </div>
        ${editable ? `
          <div style="padding:14px 16px; display:flex; gap:10px; justify-content:flex-end">
            <input type="file" accept="image/*" id="photoFile" style="display:none" />
            <button class="btn" data-action="photoPick" data-id="${esc(c.id)}">إضافة صورة</button>
            ${c.photo ? `<button class="btn danger" data-action="photoClear" data-id="${esc(c.id)}">حذف الصورة</button>` : ``}
          </div>
        ` : ``}
      </div>
    `;

    const body = `
      <div class="split ${splitClass}">
        ${schema.settings?.desktopPhotoSplit ? photoHtml : ""}
        <div class="card">
          <div class="cardHd">
            <div>
              <h2 style="margin:0">تفاصيل المرشح</h2>
              <p>${esc(c.name||"—")} • ${esc(c.nid||"—")}</p>
            </div>
            <button class="btn closeX" data-action="modalClose">✕</button>
          </div>
          <div class="cardBd">
            <div class="row">
              <div class="col">
                <label>الحالة</label>
                <select data-field="status" ${editable && !isTrainerUser ? "" : "disabled"}>${statusOptions}</select>
              </div>
              <div class="col">
                <label>المجموع</label>
                <input value="${esc(String(total))}" disabled />
              </div>
            </div>

            <div style="margin-top:10px" class="row">${fieldsHtml}</div>

            <div style="margin-top:14px" class="card">
              <div class="cardHd">
                <div>
                  <h2 style="margin:0">الدرجات</h2>
                  <p>0=أحمر • 1=أصفر • 2=أخضر — يتم احتساب المجموع تلقائياً</p>
                </div>
              </div>
              <div class="cardBd">
                <div class="scoreGrid">${scoreCards}</div>
              </div>
            </div>

            
            <div class="card" style="margin-top:14px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                <div style="font-weight:800">الملخص النهائي (جاهز للنسخ)</div>
                <button class="btn" id="copySummaryBtn">نسخ</button>
              </div>
              <textarea class="textarea" id="summaryText" readonly style="margin-top:10px;min-height:170px;white-space:pre;direction:rtl;">${esc(buildSummary(schema, c))}</textarea>
            </div>

            <div style="margin-top:14px; display:flex; justify-content:flex-end; gap:10px; flex-wrap:wrap">
              ${editable ? `<button class="btn primary" data-action="${isNew ? "candidateAdd" : "candidateSave"}" data-id="${esc(c.id)}">حفظ</button>` : ``}
              <button class="btn" data-action="modalClose">إغلاق</button>
            </div>
          </div>
        </div>
      </div>
    `;

    openModal("التفاصيل", body);

    // نسخ الملخص
    const copyBtn = document.getElementById("copySummaryBtn");
    const summaryEl = document.getElementById("summaryText");
    if(copyBtn && summaryEl){
      copyBtn.onclick = async () => {
        const txt = summaryEl.value || summaryEl.textContent || "";
        try{
          await navigator.clipboard.writeText(txt);
          toast("تم النسخ ✅");
        }catch(e){
          const ta = document.createElement("textarea");
          ta.value = txt;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
          toast("تم النسخ ✅");
        }
      };
    }


    // paste handler for photo
    if(editable){
      const handler = (e) => {
        const items = e.clipboardData?.items || [];
        for(const it of items){
          if(it.type && it.type.startsWith("image/")){
            const file = it.getAsFile();
            const reader = new FileReader();
            reader.onload = () => {
              updateCandidatePhoto(user, c.id, String(reader.result || ""));
              candidateDetailModal(user, c.id);
              toast("تم لصق الصورة");
            };
            reader.readAsDataURL(file);
            e.preventDefault();
            break;
          }
        }
      };
      document.addEventListener("paste", handler, { once:true });
    }
  }

  function scoreClass(val){
    if(String(val)==="0") return "score0";
    if(String(val)==="1") return "score1";
    return "score2";
  }
  function scoreClassForKey(key,val){
    // apply only to select 0/1/2 fields
    if(["mic","criminal","exp","license","tattoo","policeIntent","noc","exMedic"].includes(key)){
      return scoreClass(val);
    }
    return "";
  }

  

function typeLabel(t){
  if(t==="text") return "نص";
  if(t==="textarea") return "ملاحظات";
  if(t==="select") return "قائمة";
  return t;
}
function computeTotal(schema, cand){
    const qs = schema.score.questions;
    const scores = cand.scores || {};
    let sum = 0;
    for(const q of qs){
      const v = Number(scores[q.n] ?? 0); // 0/1/2
      const maxPts = (q.weight || 1);     // 1 أو 2 حسب السؤال
      // 0 => 0 ، 1 => نصف الدرجة ، 2 => الدرجة كاملة
      sum += (v/2) * maxPts;
    }
    // تقريب لرقم عشري واحد لو احتجنا
    return Math.round(sum * 10) / 10;
  }

  function buildSummary(schema, cand){
    const get = (k)=> String((cand.data||{})[k] ?? '').trim();
    const total = computeTotal(schema, cand);
    const scores = cand.scores || {};
    const answers = schema.score.questions.map(q => `السؤال ${q.n}: ${Number(scores[q.n] ?? 0)}`).join(' | ');
    const certLabel = schema.fields.find(f=>f.key==='certificate')?.label || 'شهادة عدم ممانعة';
    return [
      `الاسم : ${get('name')}`,
      `الرقم الوطني : ${get('nationalId')}`,
      `العمر : ${get('age')}`,
      `جودة المايك : ${get('micQuality')}`,
      `عدد ساعات التواجد : ${get('hours')}`,
      `جميع الاجوبة : ${answers} | المجموع: ${total}`,
      `المميزات : ${get('features')}`,
      `الملاحظات : ${get('notes')}`,
      `مسعف سابق: ${get('previousMedic')}`,
      `${certLabel} : ${get('certificate')}`,
      `المقابل: ${cand.interviewer || ''}`,
      `<@&827121686499295252>`
    ].join('\n');
  }


  function updateCandidatePhoto(actor, id, dataUrl){
    const candidates = load(KEYS.candidates, []);
    const c = candidates.find(x => x.id === id);
    if(!c) return;
    c.photo = dataUrl || null;
    save(KEYS.candidates, candidates);
    auditLog(actor, dataUrl ? "إضافة صورة" : "حذف صورة", c.name || id, { candidateId:id, candidateName:c.name||"", nationalId:c.nationalId||"" });
  }

  // ========= Actions =========
  function doLogin(){
    const u = ($("#loginUser")?.value || "").trim();
    const p = ($("#loginPass")?.value || "").trim();
    if(!u || !p){ toast("أدخل اسم المستخدم وكلمة المرور"); return; }
    const users = load(KEYS.users, []);
    const user = users.find(x => x.username === u && x.password === p);
    if(!user){ toast("بيانات الدخول غير صحيحة"); return; }
    setSession({ userId: user.id, at: nowISO() });
    setOnline(user.id, true);
    auditLog(user, "تسجيل دخول", user.username, {});
    save("hi_nav_state_v2", { page: Pages.DASH });
    render();
  }

  function doLogout(){
    const user = currentUser();
    if(user){
      setOnline(user.id, false);
      auditLog(user, "تسجيل خروج", user.username, {});
    }
    clearSession();
    save("hi_nav_state_v2", { page: Pages.LOGIN });
    render();
  }

  function candidateAdd(actor){
    if(!canEditInterview(actor)){ toast("غير مصرح"); return; }
    const candidates = load(KEYS.candidates, []);
    const id = uid();
    const schema = load(KEYS.schema, defaultSchema());
    const c = {
      id,
      createdAt: nowISO(),
      interviewer: actor.username,
      status: "pending",
      scores: {},
      totalScore: 0,
      photo: null
    };
    // init defaults
    for(const f of schema.baseFields){
      if(f.key === "interviewer") c[f.key] = actor.username;
      else c[f.key] = "";
    }
    schema.score.questions.forEach(q => c.scores[q.n] = "0");
    c.totalScore = computeTotal(schema, c);
    candidates.unshift(c);
    save(KEYS.candidates, candidates);
    auditLog(actor, "إضافة مرشح", c.name || id, { candidateId:id, candidateName:c.name||"", nationalId:c.nationalId||"" });
    toast("تمت إضافة مرشح جديد");
    save("hi_nav_state_v2", { page: Pages.INTERVIEW });
    render();
    // open modal directly
    setTimeout(() => candidateDetailModal(actor, id), 20);
  }

  function candidateSave(actor, candId){
    const schema = load(KEYS.schema, defaultSchema());
    const candidates = load(KEYS.candidates, []);
    const c = candidates.find(x => x.id === candId);
    if(!c){ toast("غير موجود"); return; }
    if(!canEditInterview(actor)){ toast("غير مصرح"); return; }

    const before = JSON.stringify(c);

    // read fields
    $$("#modalBody [data-field]").forEach(el => {
      const key = el.getAttribute("data-field");
      let val = el.value;
      if(key === "status"){
        // trainer cannot change status
        if(canTrainer(actor)) val = "pending";
        c.status = val;
        return;
      }
      if(key === "interviewer") val = actor.username;
      c[key] = val;
    });
    // read scores
    $$("#modalBody [data-score]").forEach(el => {
      const n = Number(el.getAttribute("data-score"));
      c.scores = c.scores || {};
      c.scores[n] = String(el.value);
    });

    c.interviewer = actor.username;
    c.totalScore = computeTotal(schema, c);

    save(KEYS.candidates, candidates);
    auditLog(actor, "حفظ تعديلات مرشح", c.name || candId, { candidateId:candId, candidateName:c.name||"", nationalId:c.nationalId||"", status:c.status||"" });
    toast("تم حفظ التعديلات");
    // rerender modal with updated total
    candidateDetailModal(actor, candId);

    const after = JSON.stringify(c);
    if(before !== after){
      // no-op, but keeps for future diff
    }
  }

  function candidateDelete(actor, candId){
    if(!canEditInterview(actor)){ toast("غير مصرح"); return; }
    const candidates = load(KEYS.candidates, []);
    const c = candidates.find(x => x.id === candId);
    if(!c){ toast("غير موجود"); return; }
    confirmDialog("هل تريد حذف المرشح؟", c.name || candId, () => {
      const next = candidates.filter(x => x.id !== candId);
      save(KEYS.candidates, next);
      auditLog(actor, "حذف مرشح", c.name || candId, { candidateId:candId, candidateName:c.name||"", nationalId:c.nationalId||"", status:c.status||"" });
      toast("تم حذف المرشح");
      closeModal();
      render();
    });
  }

  function userAdd(actor){
    if(!canAdmin(actor)){ toast("غير مصرح"); return; }
    const username = ($("#newUsername")?.value || "").trim();
    const password = ($("#newPassword")?.value || "").trim();
    const role = ($("#newRole")?.value || Roles.READER);
    if(!username || !password){ toast("أدخل اسم المستخدم وكلمة المرور"); return; }
    const users = load(KEYS.users, []);
    if(users.some(u => u.username === username)){ toast("اسم المستخدم موجود"); return; }
    const u = { id: uid(), username, password, role, online:false, lastSeen:null };
    users.push(u);
    save(KEYS.users, users);
    auditLog(actor, "إضافة مستخدم", username, { role });
    toast("تم إضافة المستخدم");
    render();
  }

  function userEdit(actor, userId){
    if(!canAdmin(actor)){ toast("غير مصرح"); return; }
    const users = load(KEYS.users, []);
    const u = users.find(x => x.id === userId);
    if(!u){ toast("غير موجود"); return; }
    if(u.role === Roles.SUPER){ toast("لا يمكن تعديل Super Admin"); return; }

    openModal("تعديل المستخدم", `
      <div class="row">
        <div class="col">
          <label>اسم المستخدم</label>
          <input id="editUsername" value="${esc(u.username)}" />
        </div>
        <div class="col">
          <label>كلمة المرور</label>
          <input id="editPassword" type="password" value="${esc(u.password)}" />
        </div>
        <div class="col">
          <label>الدور</label>
          <select id="editRole">
            <option value="${Roles.ADMIN}" ${u.role===Roles.ADMIN?"selected":""}>الإدارة</option>
            <option value="${Roles.TRAINER}" ${u.role===Roles.TRAINER?"selected":""}>مدرب</option>
            <option value="${Roles.READER}" ${u.role===Roles.READER?"selected":""}>قارئ</option>
          </select>
        </div>
      </div>
      <div style="margin-top:14px; display:flex; justify-content:flex-end; gap:10px">
        <button class="btn primary" data-action="userSave" data-id="${esc(u.id)}">حفظ</button>
        <button class="btn" data-action="modalClose">إلغاء</button>
      </div>
    `);
  }

  function userSave(actor, userId){
    if(!canAdmin(actor)){ toast("غير مصرح"); return; }
    const users = load(KEYS.users, []);
    const u = users.find(x => x.id === userId);
    if(!u){ toast("غير موجود"); return; }
    const newU = ($("#editUsername")?.value || "").trim();
    const newP = ($("#editPassword")?.value || "").trim();
    const newR = ($("#editRole")?.value || Roles.READER);
    if(!newU || !newP){ toast("أدخل البيانات"); return; }
    if(users.some(x => x.username === newU && x.id !== userId)){ toast("اسم المستخدم مستخدم"); return; }

    const before = { ...u };
    u.username = newU; u.password = newP; u.role = newR;
    save(KEYS.users, users);
    auditLog(actor, "تعديل مستخدم", before.username, { username:before.username, role:u.role });
    toast("تم حفظ المستخدم");
    closeModal();
    render();
  }

  function userDelete(actor, userId){
    if(!canAdmin(actor)){ toast("غير مصرح"); return; }
    const users = load(KEYS.users, []);
    const u = users.find(x => x.id === userId);
    if(!u){ toast("غير موجود"); return; }
    if(u.role === Roles.SUPER){ toast("لا يمكن حذف Super Admin"); return; }
    confirmDialog("هل تريد حذف المستخدم؟", u.username, () => {
      save(KEYS.users, users.filter(x => x.id !== userId));
      auditLog(actor, "حذف مستخدم", u.username, { role:u.role });
      toast("تم حذف المستخدم");
      render();
    });
  }

  function fieldEditorModal(actor, key=null){
    const schema = load(KEYS.schema, defaultSchema());
    const isEdit = !!key;
    const f = isEdit ? schema.baseFields.find(x => x.key === key) : null;
    if(isEdit && !f){ toast("الحقل غير موجود"); return; }

    openModal(isEdit ? "تعديل حقل" : "إضافة حقل", `
      <div class="row">
        <div class="col">
          <label>اسم الحقل (عرض)</label>
          <input id="fLabel" value="${esc(f?.label || "")}" placeholder="مثال: شهادة عدم ممانعة" />
        </div>
        <div class="col">
          <label>المفتاح (اختياري)</label>
          <input id="fKey" value="${esc(f?.key || "")}" placeholder="noc2" ${isEdit?'disabled':''} />
        </div>
      </div>
      <div class="row" style="margin-top:10px">
        <div class="col">
          <label>نوع الإدخال</label>
          <select id="fType">
            <option value="text" ${(f?.type||"text")==="text"?"selected":""}>text</option>
            <option value="textarea" ${(f?.type||"text")==="textarea"?"selected":""}>textarea</option>
            <option value="select" ${(f?.type||"text")==="select"?"selected":""}>select</option>
          </select>
        </div>
        <div class="col">
          <label>الخيارات (سطر لكل خيار) — فقط للـ select</label>
          <textarea id="fOptions" placeholder="0\n1\n2">${esc((f?.options||[]).join("\n"))}</textarea>
        </div>
      </div>
      <div style="margin-top:14px; display:flex; justify-content:flex-end; gap:10px">
        <button class="btn primary" data-action="fieldSave" data-key="${esc(key||"")}">حفظ</button>
        <button class="btn" data-action="modalClose">إلغاء</button>
      </div>
    `);
  }

  function fieldSave(actor, key){
    if(!canAdmin(actor)){ toast("غير مصرح"); return; }
    const schema = load(KEYS.schema, defaultSchema());
    const label = ($("#fLabel")?.value || "").trim();
    const type = ($("#fType")?.value || "text");
    const optionsRaw = ($("#fOptions")?.value || "");
    const options = optionsRaw.split("\n").map(x => x.trim()).filter(Boolean);
    const newKey = key || ($("#fKey")?.value || "").trim() || ("f_" + uid().slice(0,8));
    if(!label){ toast("أدخل اسم الحقل"); return; }

    const existing = schema.baseFields.find(x => x.key === newKey);
    if(existing){
      existing.label = label;
      existing.type = type;
      existing.options = type==="select" ? options : undefined;
      auditLog(actor, "تعديل حقل", label, { key:newKey });
    }else{
      schema.baseFields.push({ key:newKey, label, type, options: type==="select"? options: undefined });
      auditLog(actor, "إضافة حقل", label, { key:newKey });
    }
    schema.version = (schema.version||1) + 1;
    save(KEYS.schema, schema);
    toast("تم حفظ الحقل");
    closeModal();
    render();
  }

  function fieldDelete(actor, key){
    if(!canAdmin(actor)){ toast("غير مصرح"); return; }
    const schema = load(KEYS.schema, defaultSchema());
    const f = schema.baseFields.find(x => x.key === key);
    if(!f){ toast("غير موجود"); return; }
    if(f.readonly){ toast("لا يمكن حذف هذا الحقل"); return; }
    confirmDialog("هل تريد حذف الحقل؟", f.label, () => {
      schema.baseFields = schema.baseFields.filter(x => x.key !== key);
      schema.version = (schema.version||1) + 1;
      save(KEYS.schema, schema);
      auditLog(actor, "حذف حقل", f.label, { key });
      toast("تم حذف الحقل");
      render();
    });
  }

  
function auditActionAr(code){
  const m={
    "candidate:add":"إضافة مرشح",
    "candidate:update":"تعديل مرشح",
    "candidate:delete":"حذف مرشح",
    "candidate:photo:add":"إضافة صورة مرشح",
    "candidate:photo:delete":"حذف صورة مرشح",
    "user:add":"إضافة مستخدم",
    "user:update":"تعديل مستخدم",
    "user:delete":"حذف مستخدم",
    "field:add":"إضافة حقل مقابلة",
    "field:update":"تعديل حقل مقابلة",
    "field:delete":"حذف حقل مقابلة",
    "settings:update":"تعديل إعدادات",
    "session:login":"تسجيل دخول",
    "session:logout":"تسجيل خروج",
    "online:update":"تحديث حالة الاتصال"
  };
  return m[code] || code;
}
function auditDetailsAr(a){
  const d=a.details||{};
  const lines=[];
  if(d.candidateName) lines.push("المرشح: <b>"+esc(d.candidateName)+"</b>");
  if(d.nationalId) lines.push("الرقم الوطني: <b>"+esc(d.nationalId)+"</b>");
  if(d.status) lines.push("الحالة: <b>"+esc(d.status)+"</b>");
  if(d.username) lines.push("المستخدم: <b>"+esc(d.username)+"</b>");
  if(d.role) lines.push("الدور: <b>"+esc(d.role)+"</b>");
  if(d.fieldLabel) lines.push("الحقل: <b>"+esc(d.fieldLabel)+"</b>");
  if(d.fieldType) lines.push("النوع: <b>"+esc(d.fieldType)+"</b>");
  if(d.note) lines.push(esc(d.note));
  if(lines.length===0) return "<div class='muted'>—</div>";
  return "<div class='auditLines'>"+lines.map(x=>"<div class='auditLine'>"+x+"</div>").join("")+"</div>";
}

function auditView(actor, id){
  if(!canAdmin(actor)){ toast("لا تملك صلاحية"); return; }
  const items = load(KEYS.audit, []);
  const a = items.find(x => x.id === id);
  if(!a){ toast("غير موجود"); return; }
  const t = fmtDT(a.ts);
  openModal(`
    <div class="modalHead">
      <h2>سجل المراقبة</h2>
      <button class="iconBtn" data-action="modalClose">×</button>
    </div>
    <div class="grid3">
      <div class="field"><label>الوقت</label><div class="pill">${t}</div></div>
      <div class="field"><label>من</label><div class="pill">${esc(a.actor||"")}</div></div>
      <div class="field"><label>الدور</label><div class="pill">${esc(a.role||"")}</div></div>
    </div>
    <div class="grid2">
      <div class="field"><label>الإجراء</label><div class="pill">${auditActionAr(a.action)}</div></div>
      <div class="field"><label>المستهدف</label><div class="pill">${esc(a.target||"-")}</div></div>
    </div>
    <div class="field"><label>التفاصيل</label><div class="auditBox">${auditDetailsAr(a)}</div></div>
    <div class="modalFoot">
      <button class="btn" data-action="modalClose">إغلاق</button>
    </div>
  `);
}


  // ========= Events =========
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-action]");
    if(!t) return;

    const action = t.getAttribute("data-action");
    const user = currentUser();

    if(action === "login") return doLogin();
    if(action === "nav"){
      const page = t.getAttribute("data-page");
      save("hi_nav_state_v2", { page });
      render();
      return;
    }
    if(action === "logout") return doLogout();
    if(action === "modalClose") return closeModal();

    if(!user) return;

    if(action === "candidateAdd") return candidateAdd(user);
    if(action === "candidateAddOpen") return candidateDetailModal(user, "__new__", { __new: true });
    if(action === "candidateView") return candidateDetailModal(user, t.getAttribute("data-id"));
    if(action === "candidateSave") return candidateSave(user, t.getAttribute("data-id"));
    if(action === "candidateDelete") return candidateDelete(user, t.getAttribute("data-id"));

    if(action === "pageSet"){
      const p = Number(t.getAttribute("data-page")||"1");
      const st = load("hi_interview_page_v2", { page:1, per:10 });
      save("hi_interview_page_v2", { ...st, page:p });
      render();
      return;
    }
    if(action === "gotoPage"){
      const val = Number(($("#gotoPage")?.value || "").trim());
      if(!val || val < 1){ toast("أدخل رقم صفحة صحيح"); return; }
      const st = load("hi_interview_page_v2", { page:1, per:10 });
      save("hi_interview_page_v2", { ...st, page:val });
      render();
      return;
    }

    // Admin actions
    if(action === "userAdd") return userAdd(user);
    if(action === "userEdit") return userEdit(user, t.getAttribute("data-id"));
    if(action === "userSave") return userSave(user, t.getAttribute("data-id"));
    if(action === "userDelete") return userDelete(user, t.getAttribute("data-id"));

    // Control actions
    if(action === "fieldNew") return fieldEditorModal(user, null);
    if(action === "fieldEdit") return fieldEditorModal(user, t.getAttribute("data-key"));
    if(action === "fieldSave") return fieldSave(user, t.getAttribute("data-key") || "");
    if(action === "fieldDelete") return fieldDelete(user, t.getAttribute("data-key"));

    if(action === "auditView") return auditView(user, t.getAttribute("data-id"));

    // Photo actions
    if(action === "photoPick"){
      const id = t.getAttribute("data-id");
      const fileInput = $("#photoFile");
      if(!fileInput) return;
      fileInput.onchange = () => {
        const f = fileInput.files?.[0];
        if(!f) return;
        const r = new FileReader();
        r.onload = () => {
          updateCandidatePhoto(user, id, String(r.result||""));
          candidateDetailModal(user, id);
          toast("تم رفع الصورة");
        };
        r.readAsDataURL(f);
        fileInput.value = "";
      };
      fileInput.click();
      return;
    }
    if(action === "photoClear"){
      const id = t.getAttribute("data-id");
      updateCandidatePhoto(user, id, "");
      candidateDetailModal(user, id);
      toast("تم حذف الصورة");
      return;
    }
  });

  // Score coloring & auto-total in modal
  document.addEventListener("change", (e) => {
    const el = e.target;
    if(!(el instanceof HTMLElement)) return;

    const user = currentUser();
    if(!user) return;

    if(el.matches(".scoreSel")){
      el.classList.remove("score0","score1","score2");
      el.classList.add(scoreClass(el.value));
      // update total display instantly
      const schema = load(KEYS.schema, defaultSchema());
      const candId = $("#modalBody .btn[data-action='candidateSave']")?.getAttribute("data-id");
      if(candId){
        const candidates = load(KEYS.candidates, []);
        const c = candidates.find(x => x.id === candId);
        if(c){
          c.scores = c.scores || {};
          const n = Number(el.getAttribute("data-score"));
          c.scores[n] = String(el.value);
          const total = computeTotal(schema, c);
          // update total input
          const totalInput = $$("#modalBody input").find(i => i.previousElementSibling?.textContent?.includes("المجموع"));
          // simpler: find the second disabled input in first row
          const totals = $$("#modalBody input[disabled]");
          if(totals && totals.length){
            totals[0].value = String(total);
          }
        }
      }
    }
    if(el.matches("select[data-field]")){
      // for 0/1/2 selects
      const v = el.value;
      el.classList.remove("score0","score1","score2");
      if(["0","1","2"].includes(String(v))){
        el.classList.add(scoreClass(v));
      }
    }
  });

  // Mark offline on tab close (best-effort)
  window.addEventListener("beforeunload", () => {
    const u = currentUser();
    if(u) setOnline(u.id, false);
  });

  // ========= Start =========
  ensureSeed();
  render();
})();

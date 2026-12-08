import React, { useEffect, useState } from 'react';

async function api(path, method = 'GET', body) {
  const r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (localStorage.token || '') }, body: body && JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && localStorage.token) { localStorage.removeItem('token'); location.reload(); }
  if (!r.ok) throw new Error(d.error || 'Request failed');
  return d;
}
const Field = ({ label, ...p }) => <><label>{label}</label><input {...p} /></>;
const routeFromLocation = () => location.pathname.replace(/\/+$/, '').slice(1) || 'santa';
function PasswordField({ label, ...props }) {
  const [visible, setVisible] = useState(false);
  return <>
    <label>{label}</label>
    <div className="password-input">
      <input {...props} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        className="password-toggle"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        onClick={() => setVisible(!visible)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
          {!visible && <path d="m3 3 18 18" />}
        </svg>
      </button>
    </div>
  </>;
}
const money = n => (n || n === 0 ? '₹' + Number(n).toLocaleString('en-IN') : null);

function Auth({ onAuth }) {
  const resetToken = new URLSearchParams(location.search).get('reset');
  const [mode, setMode] = useState(resetToken ? 'reset' : 'login'), [f, setF] = useState({ join: true }), [err, setErr] = useState(''), [msg, setMsg] = useState(''), [isSubmitting, setIsSubmitting] = useState(false);
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const submit = async e => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true); setErr(''); setMsg('');
    try {
      if (mode === 'forgot') { await api('/auth/forgot', 'POST', f); setMsg('If that email is registered, a reset link is on its way.'); }
      else if (mode === 'reset') { await api('/auth/reset', 'POST', { token: resetToken, password: f.password }); history.replaceState({}, '', '/'); setMode('login'); setMsg('Password updated. Log in.'); }
      else {
        const body = mode === 'login' ? f : { ...f, orgName: f.join ? undefined : f.orgName, orgCode: f.join ? f.orgCode : undefined };
        const d = await api('/auth/' + mode, 'POST', body); localStorage.token = d.token; onAuth();
      }
    } catch (x) { setErr(x.message); }
    finally { setIsSubmitting(false); }
  };
  const title = { login: 'Log in', register: 'Create your account', forgot: 'Reset your password', reset: 'Choose a new password' }[mode];
  const cta = { login: 'Log in', register: 'Create account', forgot: 'Send reset link', reset: 'Save password' }[mode];
  return (
    <div className="auth">
      <section className="hero">
        <img className="hero-santa-image" src="/santa-claus.png" alt="" />
        <div className="hero-copy">
          <p className="hero-kicker"><span /> YOUR HOLIDAY EXCHANGE</p>
          <h1>Make the season<br /><em>more magical.</em></h1>
          <p>Bring your people together for thoughtful gifts, joyful surprises, and a little holiday magic.</p>
          <div className="hero-steps">
            <div><b>01</b><span>Join your group</span></div>
            <div><b>02</b><span>Draw a name</span></div>
            <div><b>03</b><span>Share some joy</span></div>
          </div>
          <div className="hero-footer"><span aria-hidden="true">✦</span> A little mystery. A lot of magic.</div>
        </div>
      </section>
      <form className="panel" onSubmit={submit}>
        <div className="auth-mark" aria-hidden="true">❄</div>
        <p className="auth-kicker">{mode === 'login' ? 'WELCOME BACK' : 'LET THE MAGIC BEGIN'}</p>
        <h2>{title}</h2>
        <p className="auth-subtitle">
          {mode === 'login' ? 'Sign in to your holiday exchange.' : mode === 'register' ? 'Create an account to join the celebration.' : mode === 'forgot' ? 'We’ll send a reset link if your email is registered.' : 'Choose a new password for your account.'}
        </p>
        {mode === 'register' && <>
          <Field label="Your name" required onChange={set('name')} />
          {/* <div className="row" style={{ marginTop: '.8rem' }}>
            <button type="button" className={f.join ? '' : 'ghost'} onClick={() => setF({ ...f, join: true })}>Join an organization</button>
            <button type="button" className={f.join ? 'ghost' : ''} onClick={() => setF({ ...f, join: false })}>Start one</button>
          </div> */}
          {f.join ? <Field label="Organization code" required onChange={set('orgCode')} /> : <Field label="Organization name" required onChange={set('orgName')} />}
        </>}
        {mode !== 'reset' && <Field label="Email" type="email" required onChange={set('email')} />}
        {mode !== 'forgot' && <PasswordField label={mode === 'reset' ? 'New password' : 'Password'} minLength={8} required onChange={set('password')} />}
        {err && <p className="err" role="alert">{err}</p>}{msg && <p className="ok">{msg}</p>}
        <div className="auth-submit-wrap">
          <button className="auth-submit" disabled={isSubmitting} aria-busy={isSubmitting}>
            {isSubmitting && <span className="loader" aria-hidden="true" />}
            {isSubmitting ? 'Please wait...' : cta}
          </button>
        </div>
        <div className="row auth-links">
          {mode !== 'login' && <button type="button" className="link" onClick={() => setMode('login')}>Back to log in</button>}
          {mode === 'login' && <><button type="button" className="link" onClick={() => setMode('register')}>Create an account</button>
          {/* <button type="button" className="link" onClick={() => setMode('forgot')}>Forgot password?</button> */}
          </>}
        </div>
      </form>
    </div>
  );
}

function Profile({ user, onUpdated }) {
  const [details, setDetails] = useState({ name: user.name, email: user.email });
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [profileError, setProfileError] = useState(''), [profileMessage, setProfileMessage] = useState('');
  const [passwordError, setPasswordError] = useState(''), [passwordMessage, setPasswordMessage] = useState('');
  const [savingProfile, setSavingProfile] = useState(false), [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => setDetails({ name: user.name, email: user.email }), [user.name, user.email]);

  const saveProfile = async e => {
    e.preventDefault(); setProfileError(''); setProfileMessage(''); setSavingProfile(true);
    try {
      const result = await api('/me', 'PATCH', details);
      onUpdated(result.user);
      setProfileMessage('Profile updated.');
    } catch (x) { setProfileError(x.message); }
    finally { setSavingProfile(false); }
  };

  const changePassword = async e => {
    e.preventDefault(); setPasswordError(''); setPasswordMessage('');
    if (password.newPassword !== password.confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      await api('/me/password', 'POST', { currentPassword: password.currentPassword, newPassword: password.newPassword });
      setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordMessage('Password changed.');
    } catch (x) { setPasswordError(x.message); }
    finally { setSavingPassword(false); }
  };

  return <>
  <section className="hero w-50">
    <div className="page-heading"><h2>My profile</h2><p>Manage your account details and password.</p></div>
    <form className="card account-card" onSubmit={saveProfile}>
      <h3>Profile details</h3>
      <Field label="Full name" autoComplete="name" required value={details.name} onChange={e => setDetails({ ...details, name: e.target.value })} />
      <Field label="Email address" type="email" autoComplete="email" required value={details.email} onChange={e => setDetails({ ...details, email: e.target.value })} />
      {profileError && <p className="err" role="alert">{profileError}</p>}
      {profileMessage && <p className="ok" role="status">{profileMessage}</p>}
      
      <button className="mt-20" disabled={savingProfile} aria-busy={savingProfile}>
        {savingProfile && <span className="loader" aria-hidden="true" />}
        {savingProfile ? 'Saving...' : 'Save profile'}
      </button>
    </form>
    <form className="card account-card" onSubmit={changePassword}>
      <h3>Change password</h3>
      <PasswordField label="Current password" autoComplete="current-password" required value={password.currentPassword} onChange={e => setPassword({ ...password, currentPassword: e.target.value })} />
      <PasswordField label="New password" autoComplete="new-password" minLength={8} required value={password.newPassword} onChange={e => setPassword({ ...password, newPassword: e.target.value })} />
      <PasswordField label="Confirm new password" autoComplete="new-password" minLength={8} required value={password.confirmPassword} onChange={e => setPassword({ ...password, confirmPassword: e.target.value })} />
      {passwordError && <p className="err" role="alert">{passwordError}</p>}
      {passwordMessage && <p className="ok" role="status">{passwordMessage}</p>}
   
      <button className="mt-20" disabled={savingPassword} aria-busy={savingPassword}>
        {savingPassword && <span className="loader" aria-hidden="true" />}
        {savingPassword ? 'Updating...' : 'Update password'}
      </button>
    </form>
    </section>
  </>;
}

function WishCard({ w, children }) {
  return (
    <div className={'card wish' + (w.important ? ' imp' : '') + (w.chosen ? ' got' : '')}>
      {w.image ? <img src={w.image} alt="" /> : <div className="wish-gift" aria-hidden="true">🎁</div>}
      <div>
        <div className="row"><h3>{w.name}</h3>{w.important && <span className="tag">Preferred</span>}</div>
        {w.description && <p>{w.description}</p>}
        <div className="row">{money(w.price) && <span className="price">{money(w.price)}</span>}{w.url && <a href={w.url} className="btn" target="_blank" rel="noopener noreferrer">View product</a>}</div>
        <div className="row" style={{ marginTop: '.5rem' }}>{children}</div>
      </div>
    </div>
  );
}

function Assignment() {
  const [d, setD] = useState(null), [err, setErr] = useState('');
  const load = () => api('/assignment').then(setD).catch(e => setErr(e.message));
  useEffect(() => { load(); }, []);
  if (err) return <p className="err">{err}</p>;
  if (!d) return <p>Loading…</p>;
  if (!d.drawn) return <div className="card"><h2>My Secret Santa</h2><p>Names haven't been drawn yet. Add your own wishlist while you wait; your admin will start the draw.</p></div>;
  const choose = async w => { await api(`/assignment/wishes/${w._id}/choose`, 'PATCH'); load(); };
  return <>
  <section className="hero w-50">
    <div className="reveal"><p style={{ margin: 0 }}>You are the Secret Santa for</p><h2>{d.person.name}</h2><p style={{ margin: 0 }}>{d.person.email}</p></div>
    <h3 style={{ marginTop: '1.5rem' }}>Their wishlist</h3>
    {d.wishes.length === 0 && <p>{d.person.name} hasn't added anything yet. Check back soon.</p>}
    {d.wishes.map(w => <WishCard key={w._id} w={w}>
      <button className={w.chosen ? 'ghost' : ''} onClick={() => choose(w)}>{w.chosen ? 'Unmark as my gift' : 'I’ll give this'}</button>
      {w.chosen && <span className="ok">Your pick (only you can see this)</span>}
    </WishCard>)}
  </section>
  </>;
}

function Wishlist() {
  const empty = { name: '', description: '', url: '', image: '', price: '', important: false };
  const [items, setItems] = useState([]), [f, setF] = useState(empty), [editing, setEditing] = useState(null), [err, setErr] = useState('');
  const load = () => api('/wishlist').then(setItems);
  useEffect(() => { load(); }, []);
  const set = k => e => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = async e => {
    e.preventDefault(); setErr('');
    try { await (editing ? api('/wishlist/' + editing, 'PUT', f) : api('/wishlist', 'POST', f)); setF(empty); setEditing(null); load(); } catch (x) { setErr(x.message); }
  };
  return <>
  <section className="hero w-50">
    <form className="card" onSubmit={save}>
      <h3>{editing ? 'Edit item' : 'Add to my wishlist'}</h3>
      <Field label="Product name" required value={f.name} onChange={set('name')} />
      <label>Description</label><textarea rows={2} value={f.description || ''} onChange={set('description')} />
      <Field label="Product link (optional)" type="url" value={f.url || ''} onChange={set('url')} />
      <Field label="Image URL (optional)" type="url" value={f.image || ''} onChange={set('image')} />
      <Field label="Estimated price (₹)" type="number" min="0" value={f.price} onChange={set('price')} />
      <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={f.important} onChange={set('important')} /> Mark as preferred</label>
      {err && <p className="err">{err}</p>}
      <div className="row" style={{ marginTop: '.8rem' }}><button>{editing ? 'Save changes' : 'Add item'}</button>{editing && <button type="button" className="ghost" onClick={() => { setEditing(null); setF(empty); }}>Cancel</button>}</div>
    </form>
    {items.length === 0 && <p>Your wishlist is empty. Add a few ideas so your Santa has something to go on.</p>}
    {items.map(w => <WishCard key={w._id} w={w}>
      <button className="ghost" onClick={() => { setEditing(w._id); setF({ ...empty, ...w, price: w.price ?? '' }); scrollTo(0, 0); }}>Edit</button>
      <button className="ghost" onClick={async () => { if (confirm('Delete this item?')) { await api('/wishlist/' + w._id, 'DELETE'); load(); } }}>Delete</button>
    </WishCard>)}
    </section>
  </>;
}

function Admin({ org, refresh }) {
  const [m, setM] = useState([]), [err, setErr] = useState(''), [copied, setCopied] = useState(false);
  useEffect(() => { api('/org/members').then(setM); }, []);
  const draw = async () => {
    if (!confirm(`Draw names for ${m.length} people? This can't be undone.`)) return;
    try { await api('/org/draw', 'POST'); refresh(); } catch (x) { setErr(x.message); }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(org.code);
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    } catch { alert('Copy failed. Please select the code and copy it manually.'); }
  };
  return <>
  <section className="hero w-50">
    <div className="card">
      <h3>Invite colleagues</h3>
      <p>Share this organization code:</p>
      <div className="row">
        <b style={{ fontSize: '1.4rem', letterSpacing: '.1em' }}>{org.code}</b>
        <button className="ghost" onClick={copy}>{copied ? 'Copied ✓' : 'Copy code'}</button>
      </div>
    </div>
    <div className="card">
      <h3>Draw names</h3>
      <p>{org.drawn ? 'The draw is complete. Assignments are private, even from you.' : 'Everyone gets one colleague and one Secret Santa. Nobody, including you, can see the pairings.'}</p>
      {err && <p className="err">{err}</p>}
      <button disabled={org.drawn || m.length < 3} onClick={draw}>{org.drawn ? 'Draw complete' : 'Draw Secret Santa'}</button>
      {!org.drawn && m.length < 3 && <p>At least 3 people must join first.</p>}
    </div>
    <div className="card">
  <h3>Participants ({m.length})</h3>
  <div className="table-wrap">
    <table className="table">
      <thead>
        <tr><th>#</th><th>Name</th><th>Email</th><th>Role</th></tr>
      </thead>
      <tbody>
        {m.map((p, i) => (
          <tr key={p._id}>
            <td>{i + 1}</td>
            <td>{p.name}</td>
            <td>{p.email}</td>
            <td>{p.role === 'admin' ? <span className="tag">Admin</span> : 'Member'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
</div>
</section>
  </>;
}

export default function App() {
  const [me, setMe] = useState(null), [tab, setTab] = useState(routeFromLocation), [ready, setReady] = useState(!localStorage.token), [menuOpen, setMenuOpen] = useState(false), [logoutOpen, setLogoutOpen] = useState(false);
  const refresh = () => api('/me').then(setMe).catch(() => {}).finally(() => setReady(true));
  useEffect(() => { if (localStorage.token) refresh(); }, []);
  const role = me && me.user.role;
  useEffect(() => {
    const syncRoute = () => {
      const section = routeFromLocation();
      const allowed = role === 'admin' || role === null ? ['santa', 'wish', 'admin', 'profile'] : ['santa', 'wish', 'profile'];
      if (!allowed.includes(section)) {
        history.replaceState(null, '', '/santa' + location.search);
        setTab('santa');
      } else {
        if (location.pathname !== '/' + section) history.replaceState(null, '', '/' + section + location.search);
        setTab(section);
      }
      setMenuOpen(false);
    };
    syncRoute();
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, [role]);
  useEffect(() => {
    if (!logoutOpen) return;
    const closeOnEscape = event => {
      if (event.key === 'Escape') setLogoutOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [logoutOpen]);
  const navigate = section => {
    const path = '/' + section;
    if (location.pathname !== path) history.pushState(null, '', path + location.search);
    setTab(section);
    setMenuOpen(false);
  };
  const requestLogout = () => {
    setMenuOpen(false);
    setLogoutOpen(true);
  };
  const confirmLogout = () => {
    localStorage.removeItem('token');
    setMe(null);
    setLogoutOpen(false);
  };
  if (!ready) return null;
  if (!me) return <Auth onAuth={refresh} />;
  const tabs = [['santa', 'My Secret Santa'], ['wish', 'My wishlist'], ...(me.user.role === 'admin' ? [['admin', 'Admin']] : []), ['profile', 'My profile']];
  return <>
    <header>
      <div className="header-inner">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">🎁</span>
          <div className="brand-copy"><b>Secret Santa</b><span>{me.org.name}</span></div>
        </div>
        <div className="header-user">
          <span className="user-name">{me.user.name}</span>
          <div className="header-actions">
            <button type="button" className="ghost desktop-logout" onClick={requestLogout}>Log out</button>
            <button type="button" className="menu-toggle ghost" aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={menuOpen} aria-controls="section-navigation" onClick={() => setMenuOpen(!menuOpen)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {menuOpen ? <path d="m6 6 12 12M18 6 6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
              </svg>
            </button>
          </div>
        </div>
      </div>
    </header>
    <div className="workspace-layout">
      <nav id="section-navigation" className={'section-nav' + (menuOpen ? ' is-open' : '')} aria-label="Main navigation">
        {tabs.map(([k, l]) => (
          <button key={k} type="button" className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => navigate(k)}>{l}</button>
        ))}
        <button type="button" className="mobile-logout" onClick={requestLogout}>Log out</button>
      </nav>
      <main>
        {tab === 'santa' && <Assignment key={String(me.org.drawn)} />}
        {tab === 'wish' && <Wishlist />}
        {tab === 'admin' && <Admin org={me.org} refresh={refresh} />}
        {tab === 'profile' && <Profile user={me.user} onUpdated={user => setMe({ ...me, user })} />}
      </main>
    </div>
    <div className="app-left-santa" aria-hidden="true">
      <img src="/santa-left.png" alt="" />
    </div>
    <div className="app-santa" aria-hidden="true">
      <img src="/santa-claus.png" alt="" />
    </div>
    {logoutOpen && <div className="logout-overlay" onClick={event => { if (event.target === event.currentTarget) setLogoutOpen(false); }}>
      <section className="logout-dialog" role="dialog" aria-modal="true" aria-labelledby="logout-title" aria-describedby="logout-description">
        <button type="button" className="logout-close" aria-label="Close confirmation" onClick={() => setLogoutOpen(false)}>×</button>
        <div className="logout-art"><img src="/santa-claus.png" alt="" /></div>
        <p className="logout-kicker">A LITTLE PAUSE BEFORE YOU GO</p>
        <h2 id="logout-title">Leaving the festivities?</h2>
        <p id="logout-description">Are you sure you want to log out of your Secret Santa account?</p>
        <div className="logout-actions">
          <button type="button" className="ghost" autoFocus onClick={() => setLogoutOpen(false)}>Stay signed in</button>
          <button type="button" className="logout-confirm" onClick={confirmLogout}>Log out</button>
        </div>
      </section>
    </div>}
  </>;
}
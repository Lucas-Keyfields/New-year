import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js'
import { ArrowUpRight, Check, ChevronDown, Clock3, Copy, Crown, Flame, Heart, LockKeyhole, MessageCircle, Send, Sparkles, Star, Users, Volume2, VolumeX, X } from 'lucide-react'

const TARGET = new Date('2027-01-01T00:00:00+06:30').getTime()
const ROOM = 'new-year-together-2027-private'
const COUPLE_EMAIL = 'couple-room@new-year-together.invalid'
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const db: SupabaseClient | null = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null
const palette = ['#ffd27a', '#ff7fa8', '#8bd8ff', '#c7a7ff', '#a9f0d0', '#ffffff']
const paletteNames = ['Gold', 'Rose', 'Sky', 'Violet', 'Mint', 'Starlight']

type ChatMessage = { id: string; name: string; text: string; time: number }
type Wish = { id: string; name: string; message: string; created_at?: string; local?: boolean }
type Guest = { id?: string; name?: string; score?: number; launches?: number; online_at?: string }
type PartyEvent = { kind: 'firework' | 'chat' | 'wish'; x?: number; y?: number; color?: string; message?: ChatMessage; wish?: Wish; playerId?: string; playerName?: string; points?: number; score?: number; launches?: number }

function makeId() { return Math.random().toString(36).slice(2, 10) }
function getName() {
  const saved = localStorage.getItem('nyt-name')
  return saved || `Guest ${Math.floor(100 + Math.random() * 900)}`
}
function formatCountdown(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return { days: Math.floor(seconds / 86400), hours: Math.floor((seconds % 86400) / 3600), minutes: Math.floor((seconds % 3600) / 60), seconds: seconds % 60 }
}

class FireworkEngine {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  particles: Array<{ x:number;y:number;vx:number;vy:number;life:number;max:number;color:string;size:number }> = []
  width = 0
  height = 0
  frame = 0
  running = false
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is not supported')
    this.ctx = ctx
    this.resize()
    window.addEventListener('resize', this.resize)
  }
  resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.width = window.innerWidth
    this.height = window.innerHeight
    this.canvas.width = Math.floor(this.width * dpr)
    this.canvas.height = Math.floor(this.height * dpr)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  burst(x: number, y: number, color = palette[Math.floor(Math.random() * palette.length)], count = 82) {
    const cx = x * this.width, cy = y * this.height
    for (let i = 0; i < count; i++) {
      const angle = Math.PI * 2 * i / count + Math.random() * .08
      const speed = 1.1 + Math.random() * 4.6
      this.particles.push({ x:cx, y:cy, vx:Math.cos(angle)*speed, vy:Math.sin(angle)*speed, life:55+Math.random()*45, max:100, color, size:1+Math.random()*2.2 })
    }
    if (!this.running) { this.running = true; this.animate() }
  }
  animate = () => {
    this.ctx.clearRect(0, 0, this.width, this.height)
    this.particles = this.particles.filter(p => p.life > 0)
    for (const p of this.particles) {
      p.x += p.vx; p.y += p.vy; p.vy += .018; p.vx *= .992; p.vy *= .992; p.life--
      this.ctx.globalAlpha = Math.max(0, p.life / p.max)
      this.ctx.fillStyle = p.color
      this.ctx.shadowBlur = 12; this.ctx.shadowColor = p.color
      this.ctx.beginPath(); this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); this.ctx.fill()
    }
    this.ctx.globalAlpha = 1; this.ctx.shadowBlur = 0
    if (this.particles.length) this.frame = requestAnimationFrame(this.animate)
    else { this.running = false; this.ctx.clearRect(0, 0, this.width, this.height) }
  }
  destroy() { cancelAnimationFrame(this.frame); window.removeEventListener('resize', this.resize) }
}

export default function App() {
  const [now, setNow] = useState(Date.now())
  const [name, setName] = useState(getName)
  const [nameDraft, setNameDraft] = useState(name)
  const [guests, setGuests] = useState<Guest[]>([])
  const [wishes, setWishes] = useState<Wish[]>([])
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [wishDraft, setWishDraft] = useState('')
  const [chatDraft, setChatDraft] = useState('')
  const [chatOpen, setChatOpen] = useState(false)
  const [wishOpen, setWishOpen] = useState(false)
  const [nameOpen, setNameOpen] = useState(false)
  const [toast, setToast] = useState('')
  const [color, setColor] = useState(palette[0])
  const [launches, setLaunches] = useState(() => Number(localStorage.getItem('nyt-launches')) || 0)
  const [score, setScore] = useState(() => Number(localStorage.getItem('nyt-score')) || 0)
  const launchesRef = useRef(launches)
  const scoreRef = useRef(score)
  const [soundOn, setSoundOn] = useState(false)
  const autoShowRef = useRef(false)
  const [connection, setConnection] = useState<'connecting'|'live'|'offline'>('offline')
  const [accessChecking, setAccessChecking] = useState(true)
  const [accessGranted, setAccessGranted] = useState(false)
  const [invitePassword, setInvitePassword] = useState('')
  const [gateBusy, setGateBusy] = useState(false)
  const [gateError, setGateError] = useState('')
  const [roomFull, setRoomFull] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<FireworkEngine | null>(null)
  const channelRef = useRef<RealtimeChannel | null>(null)
  const soundRef = useRef<AudioContext | null>(null)
  const guestId = useMemo(() => {
    let id = localStorage.getItem('nyt-id')
    if (!id) { id = makeId(); localStorage.setItem('nyt-id', id) }
    return id
  }, [])
  const remaining = TARGET - now
  const celebrating = remaining <= 0
  const time = formatCountdown(remaining)
  const onlineCount = Math.min(2, Math.max(guests.length, accessGranted ? 1 : 0))
  const targetColorIndex = Math.floor(now / 20000) % palette.length
  const targetColor = palette[targetColorIndex]
  const targetColorName = paletteNames[targetColorIndex]
  const leaderboard = [
    ...guests.filter(player => player.id !== guestId),
    { id: guestId, name, score, launches },
  ].sort((a, b) => (b.score || 0) - (a.score || 0) || (b.launches || 0) - (a.launches || 0)).slice(0, 2)


  useEffect(() => {
    if (!db) {
      setAccessChecking(false)
      setGateError('The private room connection is not configured. Please try again later.')
      return
    }
    let active = true
    const acceptSession = (session: import('@supabase/supabase-js').Session | null) => {
      const valid = session?.user.email?.toLowerCase() === COUPLE_EMAIL
      if (active) {
        setAccessGranted(Boolean(valid))
        setAccessChecking(false)
      }
      if (valid && session?.access_token) {
        window.setTimeout(() => { void db.realtime.setAuth(session.access_token) }, 0)
      }
    }
    db.auth.getSession().then(({ data }) => acceptSession(data.session))
    const { data: authListener } = db.auth.onAuthStateChange((_event, session) => {
      acceptSession(session)
    })
    return () => {
      active = false
      authListener.subscription.unsubscribe()
    }
  }, [])

  const enterPrivateRoom = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!db || !invitePassword.trim()) return
    setGateBusy(true)
    setGateError('')
    try {
      const { data, error } = await db.functions.invoke('party-gate', {
        body: { password: invitePassword },
      })
      if (error) {
        let message = error.message || 'The invitation could not be checked.'
        try {
          const response = (error as { context?: Response }).context
          if (response) {
            const detail = await response.clone().json()
            if (typeof detail?.error === 'string') message = detail.error
          }
        } catch { /* Keep the safe default message. */ }
        throw new Error(message)
      }
      if (!data?.token_hash) throw new Error(data?.error || 'The invitation could not be checked.')
      const { data: authData, error: authError } = await db.auth.verifyOtp({
        token_hash: data.token_hash,
        type: data.type || 'magiclink',
      })
      if (authError) throw authError
      if (!authData.session || authData.session.user.email?.toLowerCase() !== COUPLE_EMAIL) {
        throw new Error('The private room sign-in could not be completed.')
      }
      await db.realtime.setAuth(authData.session.access_token)
      setAccessGranted(true)
      setRoomFull(false)
      setInvitePassword('')
    } catch (error) {
      setGateError(error instanceof Error ? error.message : 'Unable to enter the private room.')
    } finally {
      setGateBusy(false)
    }
  }

  const leavePrivateRoom = async () => {
    if (db) {
      await db.removeAllChannels()
      await db.auth.signOut()
    }
    setAccessGranted(false)
    setGuests([])
    setMessages([])
    setConnection('offline')
  }

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!accessGranted || !canvasRef.current) return
    const engine = new FireworkEngine(canvasRef.current)
    engineRef.current = engine
    return () => { engine.destroy(); engineRef.current = null }
  }, [accessGranted])

  const playChime = useCallback(() => {
    if (!soundOn) return
    try {
      const Ctx = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctx) return
      const ctx = soundRef.current || new Ctx()
      soundRef.current = ctx
      const osc = ctx.createOscillator(), gain = ctx.createGain()
      osc.type = 'sine'; osc.frequency.setValueAtTime(660, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(990, ctx.currentTime + .14)
      gain.gain.setValueAtTime(.0001, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(.09, ctx.currentTime + .025); gain.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + .5)
      osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + .52)
    } catch { /* Audio is an optional enhancement. */ }
  }, [soundOn])

  const sendEvent = useCallback((payload: PartyEvent) => {
    channelRef.current?.send({ type: 'broadcast', event: 'party', payload })
  }, [])

  const launch = useCallback((x = .5, y = .42, chosenColor = color, remote = false, awardPoints = true) => {
    engineRef.current?.burst(x, y, chosenColor, celebrating ? 100 : 74)
    if (!remote && awardPoints) {
      const earned = chosenColor === targetColor ? 5 : 1
      const nextScore = scoreRef.current + earned
      const nextLaunches = launchesRef.current + 1
      scoreRef.current = nextScore
      launchesRef.current = nextLaunches
      setScore(nextScore)
      setLaunches(nextLaunches)
      localStorage.setItem('nyt-score', String(nextScore))
      localStorage.setItem('nyt-launches', String(nextLaunches))
      sendEvent({
        kind: 'firework', x, y, color: chosenColor,
        playerId: guestId, playerName: name, points: earned,
        score: nextScore, launches: nextLaunches,
      })
      playChime()
    }
  }, [color, celebrating, guestId, name, playChime, sendEvent, targetColor])

  useEffect(() => {
    if (!accessGranted || !celebrating || autoShowRef.current) return
    autoShowRef.current = true
    let n = 0
    const show = window.setInterval(() => {
      launch(.12 + Math.random() * .76, .16 + Math.random() * .45, palette[Math.floor(Math.random() * palette.length)], false, false)
      n++
      if (n >= 16) window.clearInterval(show)
    }, 700)
    return () => window.clearInterval(show)
  }, [accessGranted, celebrating, launch])

  useEffect(() => {
    if (!db || !accessGranted) { setConnection('offline'); setGuests([]); return }
    setConnection('connecting')
    let active = true
    const channel = db.channel(ROOM, { config: { private: true, presence: { key: guestId }, broadcast: { self: false } } })
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState() as Record<string, Guest[]>
        const unique = Object.entries(state).flatMap(([key, presences]) =>
          presences.map(player => ({ ...player, id: player.id || key }))
        )
        const participants = Object.entries(state).map(([key, presences]) => ({
          key,
          online_at: presences[0]?.online_at || '',
        })).sort((a, b) => a.online_at.localeCompare(b.online_at))
        if (active) setGuests(unique)
        if (participants.length > 2 && !participants.slice(0, 2).some(player => player.key === guestId)) {
          setRoomFull(true)
          setAccessGranted(false)
          void db.removeChannel(channel)
          void db.auth.signOut()
        }
      })
      .on('broadcast', { event: 'party' }, ({ payload }) => {
        const event = payload as PartyEvent
        if (event.kind === 'firework' && typeof event.x === 'number' && typeof event.y === 'number') {
          engineRef.current?.burst(event.x, event.y, event.color || palette[0], celebrating ? 100 : 74)
          if (event.playerId && event.playerId !== guestId) {
            setGuests(prev => {
              const current = prev.find(player => player.id === event.playerId)
              const updated: Guest = {
                ...current,
                id: event.playerId,
                name: event.playerName || current?.name || 'Guest',
                score: event.score ?? current?.score ?? 0,
                launches: event.launches ?? current?.launches ?? 0,
              }
              return current
                ? prev.map(player => player.id === event.playerId ? updated : player)
                : [...prev, updated]
            })
          }
        }
        if (event.kind === 'chat' && event.message) {
          setMessages(prev => [...prev.slice(-39), event.message!])
        }
        if (event.kind === 'wish' && event.wish) {
          setWishes(prev => [event.wish!, ...prev.filter(w => w.id !== event.wish!.id)].slice(0, 30))
        }
      })
      .subscribe(async status => {
        if (!active) return
        if (status === 'SUBSCRIBED') {
          setConnection('live')
          await channel.track({ id: guestId, name, score: scoreRef.current, launches: launchesRef.current, online_at: new Date().toISOString() })
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') setConnection('offline')
      })
    channelRef.current = channel
    db.from('wishes').select('id,name,message,created_at').order('created_at', { ascending: false }).limit(30)
      .then(({ data, error }) => { if (active && !error && data) setWishes(data as Wish[]) })
    return () => { active = false; channelRef.current = null; void db.removeChannel(channel) }
  }, [guestId, name, celebrating, accessGranted])

  useEffect(() => {
    if (connection !== 'live') return
    // Presence is for slow-changing state; individual firework scores travel over Broadcast.
    // Refreshing occasionally lets people who just joined see everyone's latest total.
    const timer = window.setInterval(() => {
      channelRef.current?.track({
        id: guestId, name, score: scoreRef.current,
        launches: launchesRef.current, online_at: new Date().toISOString(),
      })
    }, 10000)
    return () => window.clearInterval(timer)
  }, [connection, guestId, name])

  useEffect(() => {
    if (db || !wishes.length) return
    localStorage.setItem('nyt-wishes', JSON.stringify(wishes.slice(0, 30)))
  }, [wishes])

  const submitWish = async (e: React.FormEvent) => {
    e.preventDefault()
    const message = wishDraft.trim()
    if (!message) return
    const wish: Wish = { id: makeId(), name, message, created_at: new Date().toISOString(), local: !db }
    setWishes(prev => [wish, ...prev].slice(0, 30)); setWishDraft('')
    if (db) {
      const { data, error } = await db.from('wishes').insert({ name, message }).select('id,name,message,created_at').single()
      if (error) setToast('Wish saved in this session, but the shared wall could not be updated.')
      else {
        const sharedWish = data as Wish
        setWishes(prev => [sharedWish, ...prev.filter(w => w.id !== wish.id)].slice(0, 30))
        sendEvent({ kind: 'wish', wish: sharedWish })
        setToast('Your wish has joined the wall ✨')
      }
    } else setToast('Wish saved on this device. Connect Supabase to share it with everyone.')
    window.setTimeout(() => setToast(''), 4200)
  }

  const submitChat = (e: React.FormEvent) => {
    e.preventDefault()
    const text = chatDraft.trim()
    if (!text) return
    const message: ChatMessage = { id: makeId(), name, text, time: Date.now() }
    setMessages(prev => [...prev.slice(-39), message])
    sendEvent({ kind: 'chat', message })
    setChatDraft('')
  }

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = nameDraft.trim().slice(0, 24)
    if (!clean) return
    setName(clean); localStorage.setItem('nyt-name', clean); setNameOpen(false)
    if (channelRef.current) await channelRef.current.track({ id: guestId, name: clean, score: scoreRef.current, launches: launchesRef.current, online_at: new Date().toISOString() })
    setToast(`Welcome, ${clean}!`); window.setTimeout(() => setToast(''), 2500)
  }

  const copyInvite = async () => {
    try { await navigator.clipboard.writeText(window.location.href); setToast('Invite link copied. Send it to your people!') }
    catch { setToast('Copy failed — select and copy the address from your browser.') }
    window.setTimeout(() => setToast(''), 3500)
  }

  const handleSkyClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    launch((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height)
  }

  const dateLabel = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Yangon', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(TARGET))
  const countdownItems = [{ label:'days', value:String(time.days).padStart(2,'0') }, { label:'hours', value:String(time.hours).padStart(2,'0') }, { label:'minutes', value:String(time.minutes).padStart(2,'0') }, { label:'seconds', value:String(time.seconds).padStart(2,'0') }]

  return (
    <>

      {!accessGranted && (
        <main className="gate-shell">
          <div className="gate-stars" aria-hidden="true">✦　·　✧　·　✦</div>
          <section className="gate-card">
            <div className="gate-icon"><LockKeyhole size={23}/></div>
            <div className="card-overline">A LITTLE PLACE FOR TWO</div>
            <h1>{accessChecking ? 'Opening our little universe' : 'Just us, under the same sky.'}</h1>
            <p>{accessChecking ? 'Checking your private invitation…' : 'This celebration is private. Enter the password I gave you to join me.'}</p>
            {!accessChecking && (
              <form className="gate-form" onSubmit={enterPrivateRoom}>
                <label htmlFor="invite-password">INVITATION PASSWORD</label>
                <input id="invite-password" type="password" value={invitePassword} onChange={e => setInvitePassword(e.target.value)} placeholder="Enter our secret password" autoComplete="current-password" required maxLength={128}/>
                <button className="primary-button gate-submit" disabled={gateBusy || !invitePassword.trim()} type="submit">
                  {gateBusy ? <><Sparkles size={16}/> Unlocking our room…</> : <><LockKeyhole size={16}/> Enter our celebration</>}
                </button>
              </form>
            )}
            {gateError && !accessChecking && <div className="gate-error">{gateError}</div>}
            {roomFull && <div className="gate-error">Both places in our room are already occupied. Please try again when one of us leaves.</div>}
            <div className="gate-footer"><span>✧</span> ONE SKY · TWO HEARTS · OUR OWN LITTLE WORLD <span>✧</span></div>
          </section>
        </main>
      )}
    {accessGranted && <main className={`app-shell ${celebrating ? 'is-celebrating' : ''}`}>
      <canvas ref={canvasRef} className="fireworks-canvas" onClick={handleSkyClick} aria-label="Interactive fireworks sky. Click anywhere to launch a firework." />
      <div className="sky-grain" aria-hidden="true" />
      <div className="orb orb-one" /><div className="orb orb-two" /><div className="orb orb-three" />
      <header className="topbar">
        <a className="brand" href="#top" aria-label="New Year Together home"><span className="brand-mark"><Sparkles size={17}/></span><span>ONE SKY<span className="brand-light"> · JUST US TWO</span></span></a>
        <div className="top-actions">
          <span className={`connection-pill ${connection}`}><span className="status-dot"/>{connection === 'live' ? 'Private room live' : connection === 'connecting' ? 'Connecting' : 'Private room'}</span>
          <button className="icon-button" onClick={() => { setSoundOn(v => !v); setToast(soundOn ? 'Sound effects off' : 'Sound effects on'); window.setTimeout(() => setToast(''), 1800) }} aria-label={soundOn ? 'Turn sound off' : 'Turn sound on'}>{soundOn ? <Volume2 size={17}/> : <VolumeX size={17}/>}</button>
          <button className="invite-button" onClick={copyInvite}><ArrowUpRight size={15}/> Invite her</button>
          <button className="icon-button lock-room-button" onClick={leavePrivateRoom} aria-label="Lock room and leave"><LockKeyhole size={16}/></button>
        </div>
      </header>

      <section className="hero" id="top">
        <div className="eyebrow"><span className="eyebrow-line"/><Sparkles size={13}/> A LITTLE MAGIC, A BRAND NEW BEGINNING<span className="eyebrow-line"/></div>
        {celebrating ? <>
          <div className="year-kicker">THE WAIT IS OVER</div>
          <h1 className="hero-title reveal-title">HAPPY NEW YEAR<span className="title-year">2027<span className="title-period">.</span></span></h1>
          <p className="hero-copy">May this year bring you closer to everything that makes you feel alive.</p>
        </> : <>
          <div className="year-kicker">THE WORLD IS ABOUT TO TURN A PAGE</div>
          <h1 className="hero-title">A NEW YEAR<span className="title-year">IS ON THE WAY<span className="title-period">.</span></span></h1>
          <p className="hero-copy">One sky. A thousand little hopes. Let's welcome 2027 together.</p>
        </>}
        <div className="target-date"><Clock3 size={14}/>{dateLabel}<span className="date-separator">·</span> Myanmar time</div>

        {!celebrating ? <div className="countdown-wrap" aria-label="Countdown to midnight Myanmar time">
          {countdownItems.map((item, index) => <div className="time-card" key={item.label}>
            <div className="time-number" key={item.value}>{item.value}</div><div className="time-label">{item.label}</div>
            {index < 3 && <span className="time-colon">:</span>}
          </div>)}
        </div> : <div className="celebration-stamp"><span>✦</span> THE YEAR IS YOURS <span>✦</span></div>}

        <div className="hero-cta">
          <button className="primary-button" onClick={() => launch(.5, .34)}><Flame size={17}/> {celebrating ? 'Launch a firework' : 'Send a little sparkle'}</button>
          <button className="secondary-button" onClick={() => setWishOpen(true)}><Heart size={16}/> Make a wish</button>
        </div>
        <p className="sky-tip"><span className="tip-dot"/> {celebrating ? 'Tap anywhere in the sky to celebrate' : 'A little sparkle now. A sky full of magic at midnight.'}</p>
      </section>

      <section className="party-bar">
        <div className="party-stat"><span className="stat-icon"><Users size={16}/></span><span><strong>{connection === 'live' ? onlineCount : 'Just you'}</strong><small>{connection === 'live' ? 'of 2 in our room' : 'private room for two'}</small></span></div>
        <div className="party-divider"/>
        <div className="party-stat"><span className="stat-icon"><Flame size={16}/></span><span><strong>{score.toLocaleString()} pts</strong><small>your challenge score</small></span></div>
        <div className="party-divider"/>
        <div className="party-stat"><span className="stat-icon"><Heart size={16}/></span><span><strong>{wishes.length.toLocaleString()}</strong><small>wishes on the wall</small></span></div>
        <button className="chat-open" onClick={() => setChatOpen(true)}><MessageCircle size={16}/> Open party chat <span className="chat-arrow">↗</span></button>
      </section>

      <section className="lower-grid">
        <div className="feature-card wishes-card">
          <div className="card-heading"><div><div className="card-overline">A NOTE TO THE UNIVERSE</div><h2>The wish wall<span>.</span></h2></div><button className="text-button" onClick={() => setWishOpen(true)}>Write a wish <ArrowUpRight size={14}/></button></div>
          <p className="card-copy">Little hopes, big dreams, and everything in between. Leave a wish for the year ahead.</p>
          {wishes.length ? <div className="wish-list">{wishes.slice(0,3).map(w => <article className="wish-item" key={w.id}><span className="wish-star">✳</span><div><p>“{w.message}”</p><small>{w.name} <span>·</span> {w.local ? 'this device' : 'shared wish'}</small></div></article>)}</div> : <div className="empty-wishes"><Star size={17}/><span>Your first wish could be the one that starts it all.</span></div>}
        </div>
        <div className="feature-card firework-card">
          <div className="card-overline">PAINT THE NIGHT</div><h2>Your sky, your colors<span>.</span></h2>
          <p className="card-copy">Choose a color and send a firework into your shared sky. Every little burst makes your night brighter.</p>
          <div className="color-picker" aria-label="Choose a firework color">{palette.map(c => <button key={c} aria-label={`Choose ${c}`} className={`color-dot ${color === c ? 'selected' : ''}`} style={{ '--dot-color': c } as React.CSSProperties} onClick={() => setColor(c)} />)}</div>
          <button className="launch-wide" onClick={() => launch(.22 + Math.random()*.56, .25 + Math.random()*.35)}><Flame size={16}/> Launch your color <span>↗</span></button>
          <div className="challenge-target">
            <span className="target-swatch" style={{ background: targetColor, boxShadow: `0 0 14px ${targetColor}88` }} />
            <span><strong>{targetColorName} is the color of the moment</strong><small>Match it for +5 points · other colors earn +1</small></span>
            <span className="target-timer">{20 - Math.floor((now / 1000) % 20)}s</span>
          </div>
          <div className="shared-note"><Sparkles size={13}/> {connection === 'live' ? 'Your fireworks appear for everyone in the room. Scores update live.' : 'Solo practice is on. Connect to the live room to compete with friends.'}</div>
        </div>
      </section>

      <section className="feature-card leaderboard-card">
        <div className="leaderboard-head">
          <div><div className="card-overline">THE FRIENDLY COMPETITION</div><h2>Top sparks<span>.</span></h2><p className="card-copy">Every burst counts. See which of you owns the night.</p></div>
          <span className={`leader-live ${connection === 'live' ? 'is-live' : ''}`}><span className="status-dot"/>{connection === 'live' ? 'JUST YOU TWO' : 'PRIVATE ROOM'}</span>
        </div>
        <div className="leaderboard-list">
          {leaderboard.map((player, index) => <div className={`leader-row ${player.id === guestId ? 'is-you' : ''}`} key={player.id || player.name}>
            <span className={`leader-rank rank-${index + 1}`}>{index + 1}</span>
            <span className="leader-avatar">{(player.name || 'G').slice(0,1).toUpperCase()}</span>
            <span className="leader-player"><strong>{player.name || 'Guest'} {player.id === guestId && <em>YOU</em>}</strong><small>{player.launches || 0} fireworks launched</small></span>
            <strong className="leader-score">{(player.score || 0).toLocaleString()} <small>PTS</small></strong>
          </div>)}
        </div>
        <div className="leaderboard-foot"><Sparkles size={13}/> The color challenge changes every 20 seconds. Your personal score is saved on this browser.</div>
      </section>

      <footer className="footer"><div className="footer-star">✳</div><p>Wherever we are, we're under the same sky.</p><span>MADE FOR THE MOMENTS THAT MATTER · 2027</span></footer>

      {wishOpen && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setWishOpen(false) }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="wish-title"><button className="modal-close" onClick={() => setWishOpen(false)} aria-label="Close"><X size={18}/></button><div className="modal-icon"><Heart size={20}/></div><div className="card-overline">A WISH FOR THE YEAR AHEAD</div><h2 id="wish-title">Put it out into the universe<span>.</span></h2><p className="card-copy">Write something you hope to welcome into 2027.</p><form onSubmit={submitWish}><textarea maxLength={240} required value={wishDraft} onChange={e => setWishDraft(e.target.value)} placeholder="In 2027, I hope..." autoFocus/><div className="form-foot"><span>{wishDraft.length}/240</span><button className="primary-button" type="submit"><Sparkles size={15}/> Release my wish</button></div></form><div className="modal-byline">SHARED WITH EVERYONE IN THIS CELEBRATION</div></section></div>}

      {chatOpen && <aside className="chat-panel"><div className="chat-header"><div><div className="card-overline">SAME SKY, SAME MOMENT</div><h3>Party chat <span>✦</span></h3></div><button className="modal-close" onClick={() => setChatOpen(false)} aria-label="Close chat"><X size={18}/></button></div><div className="chat-status"><span className={connection === 'live' ? 'status-dot' : 'status-dot muted'}/>{connection === 'live' ? `${onlineCount} in the room` : 'Local preview chat'}</div><div className="chat-messages">{messages.length ? messages.map(m => <div className={`chat-message ${m.name === name ? 'mine' : ''}`} key={m.id}><strong>{m.name}</strong><p>{m.text}</p><small>{new Date(m.time).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' })}</small></div>) : <div className="chat-empty"><MessageCircle size={22}/><p>The room is quiet. Be the first to say hello.</p></div>}</div><form className="chat-form" onSubmit={submitChat}><input value={chatDraft} onChange={e => setChatDraft(e.target.value)} placeholder="Send a little hello..." maxLength={180}/><button aria-label="Send message" type="submit"><Send size={17}/></button></form><div className="chat-footnote">{connection === 'live' ? 'Messages are shared with people in this room.' : 'Connect Supabase to chat with everyone.'}</div></aside>}

      {nameOpen && <div className="modal-backdrop"><section className="modal-card name-modal" role="dialog" aria-modal="true"><button className="modal-close" onClick={() => setNameOpen(false)} aria-label="Close"><X size={18}/></button><div className="modal-icon"><Crown size={20}/></div><div className="card-overline">YOUR PARTY NAME</div><h2>How should we call you<span>?</span></h2><form onSubmit={saveName}><input className="name-input" value={nameDraft} onChange={e => setNameDraft(e.target.value)} maxLength={24} required autoFocus/><button className="primary-button" type="submit"><Check size={15}/> Save my name</button></form></section></div>}

      <button className="name-chip" onClick={() => { setNameDraft(name); setNameOpen(true) }}><span className="avatar-dot">{name.charAt(0).toUpperCase()}</span>{name}<ChevronDown size={13}/></button>
      {toast && <div className="toast"><Check size={15}/>{toast}</div>}
    </main>}
    </>
  )
}

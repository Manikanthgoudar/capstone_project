import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Wifi, BatteryCharging, MapPin, Clock, Zap, Shield, BarChart2 } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { SignalFlowSVG } from '../components/SignalFlowSVG';

function TopBar() {
  return (
    <header className="sticky top-0 z-30 bg-white/80 backdrop-blur border-b border-slate-100">
      <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <rect width="32" height="32" rx="9" fill="#14b8a6" />
            <circle cx="9" cy="16" r="2.6" fill="white" />
            <circle cx="16" cy="16" r="2.6" fill="white" opacity="0.85" />
            <circle cx="23" cy="16" r="2.6" fill="white" opacity="0.7" />
            <path d="M9 16 Q12.5 11 16 16 Q19.5 21 23 16" stroke="white" strokeWidth="1.2" fill="none" opacity="0.4" />
          </svg>
          <span className="font-display font-bold text-slate-800">CAMD</span>
        </div>
        <nav className="hidden sm:flex items-center gap-6 text-sm font-medium text-slate-500">
          <a href="#how" className="hover:text-teal-600 transition-colors focus:outline-none focus:underline">How it works</a>
          <a href="#signals" className="hover:text-teal-600 transition-colors focus:outline-none focus:underline">Signals</a>
        </nav>
        <div className="flex items-center gap-3">
          <Link to="/signin">
            <Button variant="ghost" size="sm">Sign in</Button>
          </Link>
          <Link to="/signup">
            <Button size="sm">Get started</Button>
          </Link>
        </div>
      </div>
    </header>
  );
}

const signals = [
  { icon: Wifi, label: 'Network', desc: 'Connection type, signal strength, RTT, downlink' },
  { icon: BatteryCharging, label: 'Battery', desc: 'Charge level and charging state' },
  { icon: MapPin, label: 'Location', desc: 'Position, speed and movement detection' },
  { icon: Clock, label: 'Time', desc: 'Local hour, timezone, working vs quiet hours' },
  { icon: Zap, label: 'Activity', desc: 'Active, idle, moving or stationary detection' },
  { icon: Shield, label: 'Device', desc: 'Online status, visibility, device type' },
];

export function Landing() {
  return (
    <div className="min-h-screen bg-canvas">
      <TopBar />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="max-w-5xl mx-auto px-6 pt-20 pb-16">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-teal-50 border border-teal-100 text-teal-700 text-xs font-medium mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-pulse" />
              Real-time context · Adaptive delivery
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-bold text-slate-800 leading-tight mb-6">
              Messages that arrive at{' '}
              <span className="text-teal-500">exactly the right moment</span>
            </h1>
            <p className="text-lg text-slate-500 leading-relaxed mb-8">
              The framework reads your device's real signals — network quality, battery,
              location, and time — then decides how, when, and in what form to deliver
              every message. No guessing. No wasted bandwidth.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to="/signup">
                <Button size="lg" rightIcon={<ArrowRight size={18} />}>
                  Get started free
                </Button>
              </Link>
              <a href="#how">
                <Button size="lg" variant="outline">
                  See how it works
                </Button>
              </a>
            </div>
          </div>
        </div>
        {/* Decorative background blobs */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-teal-50 rounded-full blur-3xl opacity-50 -translate-y-1/2 translate-x-1/2 pointer-events-none" />
        <div className="absolute bottom-0 left-1/4 w-64 h-64 bg-sky-50 rounded-full blur-3xl opacity-40 pointer-events-none" />
      </section>

      {/* Signal flow illustration */}
      <section id="how" className="bg-white border-y border-slate-100 py-16 px-6">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="font-display text-2xl font-bold text-slate-800 mb-2">The adaptive delivery pipeline</h2>
            <p className="text-slate-500">Four steps, fully automated, backed by real data.</p>
          </div>
          <SignalFlowSVG className="w-full max-w-3xl mx-auto" />
          <div className="grid sm:grid-cols-4 gap-4 mt-10">
            {[
              { title: 'Sense', color: 'teal', desc: 'Live browser APIs read network, battery, location and activity continuously.' },
              { title: 'Decide', color: 'sky', desc: 'A rule engine evaluates context plus message priority to pick channel, timing and format.' },
              { title: 'Deliver', color: 'amber', desc: 'The best available channel — in-app, push, email or SMS — executes the delivery.' },
              { title: 'Track', color: 'purple', desc: 'Every attempt is recorded, acknowledgements confirmed and analytics computed live.' },
            ].map(({ title, desc, color }) => (
              <div
                key={title}
                className={`p-4 rounded-2xl border ${
                  color === 'teal' ? 'bg-teal-50 border-teal-100' :
                  color === 'sky' ? 'bg-sky-50 border-sky-100' :
                  color === 'amber' ? 'bg-amber-50 border-amber-100' :
                  'bg-slate-50 border-slate-100'
                }`}
              >
                <div className="font-display font-bold text-slate-800 mb-1">{title}</div>
                <p className="text-sm text-slate-500">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Signals section */}
      <section id="signals" className="max-w-5xl mx-auto px-6 py-16">
        <div className="text-center mb-10">
          <h2 className="font-display text-2xl font-bold text-slate-800 mb-2">Six live signals, zero guessing</h2>
          <p className="text-slate-500">Every piece of context is read directly from your device's browser APIs.</p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {signals.map(({ icon: Icon, label, desc }) => (
            <div key={label} className="bg-white rounded-2xl border border-slate-100 shadow-card p-5 hover:shadow-card-hover hover:-translate-y-0.5 transition-all">
              <div className="w-10 h-10 rounded-xl bg-teal-50 flex items-center justify-center mb-3">
                <Icon size={20} className="text-teal-600" strokeWidth={1.5} />
              </div>
              <div className="font-display font-semibold text-slate-800 mb-1">{label}</div>
              <p className="text-sm text-slate-500">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="bg-teal-500 py-16 px-6">
        <div className="max-w-2xl mx-auto text-center">
          <h2 className="font-display text-3xl font-bold text-white mb-3">
            Ready to see it in action?
          </h2>
          <p className="text-teal-100 mb-6">
            Sign up, open the Live Context page and watch your device's signals update in real time.
          </p>
          <Link to="/signup">
            <Button
              size="lg"
              className="bg-white text-teal-700 hover:bg-teal-50 !shadow-none"
              rightIcon={<ArrowRight size={18} />}
            >
              Create your account
            </Button>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-100 py-8 px-6 text-center text-sm text-slate-400">
        CAMD Framework — Context-Aware Adaptive Message Delivery for Mobile Networks
      </footer>
    </div>
  );
}

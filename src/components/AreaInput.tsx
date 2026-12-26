'use client';
export default function AreaInput({ value, onChange, placeholder, areas }: { value: string; onChange: (v: string) => void; placeholder?: string; areas: { name: string }[] }) {
  return <><input className="in" list="areas" value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} autoComplete="off" /><datalist id="areas">{areas.map(a => <option key={a.name} value={a.name} />)}</datalist></>;
}

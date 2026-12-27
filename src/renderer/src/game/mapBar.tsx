// Carte de Sinnoh : le nom du lieu s'écrit dans le bandeau du bas de l'image, comme à la console (en Vol, la
// question à gauche et le nom après la flèche) ; les descriptions de l'écran du bas vont à côté de la carte.
const BAR = { w: 256, h: 192, top: 172, nameX: 122 }

export function MapBar({ prompt, name }: { prompt: string | null; name: string }) {
  const y = `${(BAR.top / BAR.h) * 100}%`
  const at = (x: number): string => `${(x / BAR.w) * 100}%`
  const cls = 'pointer-events-none absolute flex items-center whitespace-nowrap font-bold leading-none text-slate-900'
  const style = { top: y, height: `${(16 / BAR.h) * 100}%`, fontSize: `${(11 / BAR.w) * 100}cqw` }
  if (prompt === null)
    return (
      <div className={`${cls} justify-center`} style={{ ...style, left: at(24), width: at(208) }}>
        {name}
      </div>
    )
  return (
    <>
      <div className={cls} style={{ ...style, left: at(24) }}>
        {prompt}
      </div>
      <div className={cls} style={{ ...style, left: at(BAR.nameX + 24) }}>
        {name}
      </div>
    </>
  )
}

export function MapPlaceText({ text }: { text?: { area?: string; land?: string } }) {
  return (
    <>
      {[text?.land, text?.area].map((t, i) =>
        t ? (
          <p key={i} className={`whitespace-pre-line text-sm ${i ? 'text-slate-200' : 'font-semibold text-sky-200'}`}>
            {t.replace(/[\n\r\f]+/g, ' ')}
          </p>
        ) : null
      )}
    </>
  )
}

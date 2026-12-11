// UMAHZ – animated clinical test guide (React, no extra libraries).
// Usage: <TestGuide test={testObjectFromTestsJson} basePath="/storage/clinical-tests/" />
import { useEffect, useState } from "react";
import "./TestGuide.css";

export default function TestGuide({ test, basePath = "/clinical-tests/" }) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => { setStep(0); setPlaying(true); }, [test?.id]);
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setStep(s => (s + 1) % test.steps.length), 3500);
    return () => clearTimeout(t);
  }, [step, playing, test]);

  if (!test) return null;
  return (
    <div className="tg">
      <div className="tg-head">
        <span className="tg-region">{test.region}</span>
        <h2>{test.name}</h2>
        <p>Assesses: <b>{test.assesses}</b></p>
      </div>

      <div className="tg-img">
        {/* key forces the slow zoom to restart on every step */}
        <img key={step} src={basePath + test.image} alt={test.name} />
        <div className="tg-caption" key={"c" + step}>
          <span>{step + 1}</span>{test.steps[step]}
        </div>
      </div>

      <div className="tg-controls">
        <button onClick={() => setStep(s => (s - 1 + test.steps.length) % test.steps.length)}>‹</button>
        <button onClick={() => setPlaying(p => !p)}>{playing ? "Pause" : "Play"}</button>
        <button onClick={() => setStep(s => (s + 1) % test.steps.length)}>›</button>
        <div className="tg-dots">
          {test.steps.map((_, i) => (
            <i key={i} className={i === step ? "on" : ""} onClick={() => { setStep(i); setPlaying(false); }} />
          ))}
        </div>
      </div>

      <ol className="tg-steps">
        {test.steps.map((s, i) => (
          <li key={i} className={i === step ? "on" : ""} onClick={() => { setStep(i); setPlaying(false); }}>{s}</li>
        ))}
      </ol>

      <div className="tg-results">
        <div className="pos"><h4>Positive test</h4><p>{test.positive}</p></div>
        <div className="neg"><h4>Normal / negative</h4><p>{test.negative}</p></div>
      </div>
      <div className="tg-tip"><b>Clinical tip:</b> {test.tip}</div>
      <a className="tg-dl" href={basePath + test.poster_png} download>Download poster</a>
    </div>
  );
}

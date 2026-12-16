import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import toast from 'react-hot-toast';

// Only offer dictation when the browser exposes explicitly on-device recognition.
export function LocalDictation({ onText }) {
  const current = useRef(null);
  const [listening, setListening] = useState(false);
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  useEffect(() => () => {
    const speech = current.current;
    current.current = null;
    speech?.abort();
  }, []);
  if (!Recognition || !('processLocally' in Recognition.prototype)) return null;

  function toggle() {
    if (current.current) { current.current.stop(); return; }
    try {
      const speech = new Recognition();
      speech.processLocally = true;
      speech.lang = navigator.language;
      speech.onresult = event => {
        if (current.current === speech) onText(event.results[0][0].transcript);
      };
      speech.onerror = () => {
        if (current.current === speech) toast.error('Check microphone permission and your local speech language pack.');
      };
      speech.onend = () => {
        if (current.current === speech) { current.current = null; setListening(false); }
      };
      current.current = speech;
      speech.start();
      setListening(true);
    } catch {
      current.current = null;
      setListening(false);
      toast.error('Local dictation is unavailable. Type your question instead.');
    }
  }

  return <button type="button" className="desk-attach" aria-pressed={listening}
    title="Dictate on this device" aria-label={listening ? 'Stop dictation' : 'Dictate on this device'}
    onClick={toggle}>{listening ? <Square size={16} /> : <Mic size={16} />}</button>;
}

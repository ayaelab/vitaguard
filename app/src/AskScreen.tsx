import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { addUse, ask, buildFacts, Context, DAILY_LIMIT, Fact, isEmergency, usedToday } from './assistant';

type Msg = { role: 'user' | 'assistant'; text: string; fact?: Fact; error?: boolean; sos?: boolean };

const SUGGESTIONS = ['Is my heart rate OK?', 'What does Feels like mean?', 'What should I do in the heat?', 'Did my supervisor see my alert?'];

export default function AskScreen({ ctx, onClose, onSOS, embedded }: { ctx: Context; onClose: () => void; onSOS: () => void; embedded?: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [used, setUsed] = useState(0);
  const list = useRef<any>(null);
  const left = DAILY_LIMIT - used;

  useEffect(() => { usedToday().then(setUsed).catch(() => {}); }, []);
  useEffect(() => { setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50); }, [msgs, busy]);

  const send = async (raw: string) => {
    const q = raw.trim();
    if (!q || busy) return;
    setInput('');
    const history = msgs.filter((m) => !m.error && !m.sos).map(({ role, text }) => ({ role, text }));
    if (isEmergency(q)) {
      setMsgs((m) => [...m, { role: 'user', text: q }, { role: 'assistant', sos: true, text: 'If you are hurt or feel unwell, stop work and get help now. Hold the button below, or the button on your vest, for 1 second to send an SOS.' }]);
      return;
    }
    if (left <= 0) {
      setMsgs((m) => [...m, { role: 'user', text: q }, { role: 'assistant', error: true, text: `You've used today's ${DAILY_LIMIT} questions. Ask again tomorrow, or check the Guide tab.` }]);
      return;
    }
    setMsgs((m) => [...m, { role: 'user', text: q }]);
    setBusy(true);
    try {
      const { text, fact } = await ask(buildFacts(ctx), history, q, ctx.worker.name.split(' ')[0]);
      await addUse();
      setUsed(await usedToday());
      setMsgs((m) => [...m, { role: 'assistant', text, fact }]);
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      setMsgs((m) => [...m, { role: 'assistant', error: true, text: /quota|429|exhausted/i.test(msg) ? 'The free AI limit has been reached for now. Please try again later.' : `Ask VitaGuard is not available right now.\n\nDetails: ${msg.slice(0, 200)}` }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={[s.wrap, embedded && s.wrapEmbedded]} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={embedded ? 0 : 0}>
      <View style={[s.head, embedded && { paddingTop: 12 }]}>
        <View style={s.headIcon}><Ionicons name="sparkles" size={18} color="#0b0b0b" /></View>
        <View style={{ flex: 1 }}>
          <Text style={s.headTitle}>Ask VitaGuard</Text>
          <Text style={s.headSub}>Answers from your vest readings</Text>
        </View>
        {msgs.length > 0 && <Pressable onPress={() => setMsgs([])} style={s.newBtn}><Text style={s.newText}>New chat</Text></Pressable>}
        {!embedded && <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close"><Ionicons name="close" size={26} color="#52514e" /></Pressable>}
      </View>

      <ScrollView ref={list} style={{ flex: 1 }} contentContainerStyle={s.list} keyboardShouldPersistTaps="handled">
        {!msgs.length && (
          <View style={s.hello}>
            <View style={s.helloIcon}><Ionicons name="sparkles" size={24} color="#0b0b0b" /></View>
            <Text style={s.helloTitle}>Hi {ctx.worker.name.split(' ')[0]}, how can I help?</Text>
            <Text style={s.helloText}>Ask about your readings, the heat, your alerts or what to do. I am not a doctor. In an emergency, use SOS.</Text>
            <View style={s.sugs}>
              {SUGGESTIONS.map((q) => (
                <Pressable key={q} style={s.sug} onPress={() => send(q)}><Text style={s.sugText}>{q}</Text></Pressable>
              ))}
            </View>
          </View>
        )}
        {msgs.map((m, i) => (
          <View key={i} style={[s.msg, m.role === 'user' ? s.msgUser : s.msgBot, m.error && s.msgErr, m.sos && s.msgSos]}>
            <Text style={[s.msgText, m.role === 'user' && { color: '#fff' }]}>{m.text}</Text>
            {m.fact && (
              <View style={s.fact}>
                <Ionicons name="clipboard-outline" size={13} color="#6b7a00" />
                <Text style={s.factText}>{m.fact.label}: <Text style={{ fontWeight: '700', color: '#0b0b0b' }}>{m.fact.value}</Text></Text>
              </View>
            )}
            {m.sos && (
              <Pressable style={s.sosBtn} onLongPress={onSOS} delayLongPress={1000}>
                <Text style={s.sosText}>Hold for SOS</Text>
              </Pressable>
            )}
          </View>
        ))}
        {busy && <View style={[s.msg, s.msgBot]}><Text style={s.typing}>• • •</Text></View>}
      </ScrollView>

      <View style={s.inputRow}>
        <TextInput
          style={s.input} value={input} onChangeText={setInput} placeholder="Ask a question…" placeholderTextColor="#9a9892"
          onSubmitEditing={() => send(input)} returnKeyType="send" multiline={false}
        />
        <Pressable style={[s.send, (!input.trim() || busy) && { opacity: 0.35 }]} disabled={!input.trim() || busy} onPress={() => send(input)} accessibilityLabel="Send">
          <Ionicons name="arrow-forward" size={20} color="#fff" />
        </Pressable>
      </View>
      <Text style={[s.foot, embedded && { paddingBottom: 8 }]}>{Math.max(0, left)} of {DAILY_LIMIT} questions left today · Not medical advice</Text>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#fafaf8', borderTopWidth: 7, borderTopColor: '#E4F23A' },
  wrapEmbedded: { borderTopWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 54, paddingBottom: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e7e6e1' },
  headIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#E4F23A', alignItems: 'center', justifyContent: 'center' },
  headTitle: { fontSize: 17, fontWeight: '800', color: '#0b0b0b' },
  headSub: { fontSize: 12, color: '#87857f' },
  newBtn: { borderWidth: 1, borderColor: '#e7e6e1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  newText: { fontSize: 12, color: '#52514e', fontWeight: '600' },
  list: { padding: 16, gap: 12, flexGrow: 1 },
  hello: { marginTop: 'auto', marginBottom: 'auto', gap: 8 },
  helloIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#E4F23A', alignItems: 'center', justifyContent: 'center' },
  helloTitle: { fontSize: 21, fontWeight: '800', color: '#0b0b0b', marginTop: 6 },
  helloText: { fontSize: 14, color: '#52514e', lineHeight: 20, marginBottom: 6 },
  sugs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sug: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e7e6e1', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  sugText: { fontSize: 13, color: '#0b0b0b', fontWeight: '500' },
  msg: { maxWidth: '88%', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  msgUser: { alignSelf: 'flex-end', backgroundColor: '#0B38A9', borderBottomRightRadius: 4 },
  msgBot: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: '#e7e6e1', borderLeftWidth: 3, borderLeftColor: '#C3D11A', borderBottomLeftRadius: 4 },
  msgErr: { borderLeftColor: '#d03b3b' },
  msgSos: { borderLeftColor: '#d03b3b', backgroundColor: '#fdf0f0' },
  msgText: { fontSize: 15, lineHeight: 21, color: '#0b0b0b' },
  fact: { flexDirection: 'row', gap: 6, alignItems: 'flex-start', marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#eeede9', borderStyle: 'dashed' },
  factText: { flex: 1, fontSize: 12, color: '#52514e' },
  sosBtn: { marginTop: 10, backgroundColor: '#d03b3b', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  sosText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  typing: { fontSize: 18, color: '#87857f', letterSpacing: 2 },
  inputRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#e7e6e1', backgroundColor: '#fff' },
  input: { flex: 1, borderWidth: 1, borderColor: '#e7e6e1', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15, color: '#0b0b0b' },
  send: { width: 46, height: 46, borderRadius: 12, backgroundColor: '#0b0b0b', alignItems: 'center', justifyContent: 'center' },
  foot: { fontSize: 11, color: '#87857f', textAlign: 'center', paddingTop: 6, paddingBottom: 28, backgroundColor: '#fff' },
});

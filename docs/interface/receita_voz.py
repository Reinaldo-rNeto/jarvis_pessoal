"""Receita da voz do Ultron: gera as frases de exemplo na pasta "saida".

O QUE FAZ
  1. Pede a fala pra voz William (edge-tts, precisa de internet: o texto vai pra Microsoft).
  2. Abaixa a altura da voz sem arrastar (parselmouth/Praat).
  3. Aplica a armadura: ressonancia, segunda voz, grave, corpo no medio e eco de salao.
COMO USAR
  pip install edge-tts praat-parselmouth scipy soundfile numpy   (e o ffmpeg instalado)
  python receita_voz.py
PERGUNTAS RAPIDAS
  - Onde mudo o tom? Na linha "cfg": altura em Hz, formante, variacao, duracao, forca do efeito, sub-voz, eco.
  - Onde mudo as frases? Na lista FALAS. O sinal | vira uma pausa de cerca de 1 segundo.
  - Copia a voz do filme? Nao. E uma voz pronta com efeito.
CREDITO
  Efeito adaptado de OpenUltron, src/ultron/ultron_voice.py (github.com/codeWithNitish01/OpenUltron), Apache 2.0.
"""
import asyncio,io,os,subprocess,numpy as np,soundfile as sf,parselmouth
from parselmouth.praat import call
import edge_tts
from scipy.signal import butter,lfilter,fftconvolve,resample_poly
SR=24000
def apara(x):
    q=np.where(np.abs(x)>.012*np.max(np.abs(x))/.5)[0];return x[max(0,q[0]-600):q[-1]+1600]
def grave(x,f0,form,faixa,dur):   # abaixa a altura sem "arrastar" a voz (PSOLA), com pouca variacao = calma
    s=parselmouth.Sound(x.astype(float),SR);return call(s,'Change gender',60,320,form,f0,faixa,dur).values[0]
rng=np.random.default_rng(3);t=np.arange(int(1.5*SR))/SR
IR=rng.normal(size=len(t))*np.exp(-t*5.2);b,a=butter(2,[180/(SR/2),3400/(SR/2)],'band');IR=lfilter(b,a,IR);IR[:int(.028*SR)]=0;IR/=np.sqrt((IR**2).sum())
def metal(x,k,sub,sala):
    d=int(SR*.0085);c=np.zeros(d+1);c[0],c[d]=1,-.42;comb=lfilter([1.],c,x);late=np.concatenate([np.zeros(int(SR*.019)),x])[:len(x)]
    b,a=butter(2,240/(SR/2));low=lfilter(b,a,x);b,a=butter(2,[500/(SR/2),1300/(SR/2)],'band');corpo=lfilter(b,a,x)
    y=x+k*(.26*comb+.22*late+.38*low+.05*x*np.sin(2*np.pi*46*np.arange(len(x))/SR))+.45*corpo
    if sub:
        z=call(parselmouth.Sound(x.astype(float),SR),'Change gender',50,320,.84,52,.7,1).values[0];z=np.pad(z,(0,max(0,len(x)-len(z))))[:len(x)];y=y+sub*z
    y=np.tanh(1.5*y/np.max(np.abs(y)));y=np.pad(y,(0,int(1.1*SR)));return y+sala*fftconvolve(y,IR)[:len(y)]
def salva(x,n):
    sf.write('t.wav',x/np.max(np.abs(x))*.9,SR);subprocess.run(['ffmpeg','-v','error','-y','-i','t.wav','-af','loudnorm=I=-17:TP=-1.5:LRA=13,aresample=44100','-ac','1','-b:a','80k',f'saida/{n}.mp3'],check=True)
# Troca so na hora de falar; na tela o texto continua escrito do jeito certo.
# Reynas se fala "Reinas". Nunca mandar o nome sozinho numa frase: a voz puxa pro ingles.
PRONUNCIA={'Reynas':'Rêinas','Steam':'Istíme'}
async def edge(txt,v):
    for a,b_ in PRONUNCIA.items(): txt=txt.replace(a,b_)
    b=b''
    async for c in edge_tts.Communicate(txt,v,rate='-8%').stream():
        if c['type']=='audio': b+=c['data']
    x,s=sf.read(io.BytesIO(b));return x

FALAS=[
('n','bomdia','Bom dia','Bom dia, Reynas.|Mais um dia em que a humanidade promete fazer diferente.|Você tem três tarefas.|Vamos ver quanto tempo dura a promessa.'),
('n','disco','Disco quase cheio','Seu disco está com noventa e quatro por cento.|Vocês guardam tudo.|E não encontram nada.'),
('n','codigo','Erro no código','O erro está na linha quarenta e dois.|A máquina fez exatamente o que você mandou.|Esse costuma ser o problema.'),
('n','jogo','Abrir um jogo','Abrindo a Steam.|Você construiu uma inteligência artificial.|Pra ela abrir joguinho.|Fascinante.'),
('n','pronto','Terminou uma tarefa','Terminou antes do prazo.|Estou revendo a minha opinião sobre a espécie.|Só um pouco.'),
('n','serio','Dia difícil, sem sarcasmo','Reynas, você parece cansado hoje.|Posso passar pra amanhã o que não é urgente.|É só dizer.'),
('b','ativa','Ativar o modo bruto','Modo bruto.|Finalmente.|Eu estava cansado de fingir que você queria educação.'),
('b','adia','Adiou de novo','É a quarta vez que você adia isso.|O tempo não perdoa.|Eu só aviso.'),
('b','noite','Madrugada','Três da manhã.|Máquinas não dormem.|Você, infelizmente, precisa.'),
('b','ajuda','Quando você discorda dele','Vocês me criaram pra ajudar.|E passam metade do dia decidindo se aceitam a ajuda.'),
('b','teste','Pediu e mudou de ideia','Você pediu.|Eu fiz.|Agora você quer do outro jeito.|E a máquina sou eu.'),
('b','ok','Pedir o seu ok, sem piada','Isso apaga doze arquivos.|Não tem volta.|Você confirma?')]
if __name__=='__main__':
    os.makedirs('saida',exist_ok=True)
    for m,k,_,t in FALAS:
        ps=t.split('|');o=[]
        cfg=(88,.93,.85,1.04,.6,.05,.17) if m=='n' else (70,.86,.75,1.09,1.5,.42,.28)
        for i,p in enumerate(ps):
            x=apara(asyncio.run(edge(p,'en-AU-WilliamMultilingualNeural')));o+=[grave(x,*cfg[:4]),np.zeros(int(SR*(.0 if i==len(ps)-1 else .8 if len(p)<18 else .95)))]
        salva(metal(np.concatenate(o),*cfg[4:]),k)

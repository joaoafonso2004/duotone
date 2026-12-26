import {useEffect,useMemo,useState} from 'react';
import * as Crypto from 'expo-crypto';
import { appearanceOf,definirEstatisticasPublicas,saveProfileEdits,type SocialProfile,type ProfileHighlights } from '../api/profiles';
import { setPlaylistVisibility } from '../api/playlists';
import { escolhaNaLeaderboard,type EscolhaNaLeaderboard } from '../api/leaderboard';
import { getLibrary } from '../api/library';
import { lerFaixas } from '../lib/cacheDaBiblioteca';
import { pickProfileImage,prepareProfileImage,type SelectedProfileImage } from '../lib/profileImage';
import { LARGURA_DA_CAPA,LARGURA_DO_AVATAR,RACIO_DA_CAPA,RACIO_DO_AVATAR,zoomMaximo,ZOOM_MINIMO } from '../lib/profileImageCrop';
import { mediaBucket,removeProfileMedia,useProfileMedia,type ProfileMediaKind } from '../lib/profileMedia';
import { displayArtist } from '../lib/artistName';
import { supabase } from '../lib/supabase';
import { useSocial } from '../state/social';
import type { Playlist,Track } from '../types';

export type PropsDoEditor={profile:SocialProfile;highlights:ProfileHighlights|null;playlists:Playlist[];onClose:()=>void;onSaved:()=>void};

const parada=(x:number,y:number,zoom:number)=>x===0.5&&y===0.5&&zoom===ZOOM_MINIMO;

/**
 * O que se edita no perfil, e como se grava: o mesmo no iPhone (`ProfileEditor.tsx`, o próprio perfil a
 * editar-se, 22/12) e no PC (`ProfileEditor.web.tsx`, o diálogo). Aqui não se desenha nada.
 */
export function useEditorDoPerfil({profile,highlights,playlists,onClose,onSaved}:PropsDoEditor) {
  const [featured,setFeatured]=useState(highlights);
  const [value,setValue]=useState(()=>appearanceOf(profile));
  const [name,setName]=useState(profile.profile.name);
  const username=profile.profile.username || '';
  const [avatar,setAvatar]=useState<SelectedProfileImage|null>(null);
  const [cover,setCover]=useState<SelectedProfileImage|null>(null);
  const [avatarX,setAvatarX]=useState(0.5),[avatarY,setAvatarY]=useState(0.5);
  const [coverX,setCoverX]=useState(0.5),[coverY,setCoverY]=useState(0.5);
  const [avatarZoom,setAvatarZoom]=useState(ZOOM_MINIMO),[coverZoom,setCoverZoom]=useState(ZOOM_MINIMO);
  const [visiveis,setVisiveis]=useState<Record<string,boolean>>(()=>Object.fromEntries(playlists.map(p=>[p.id,!!p.visibleOnProfile])));
  const [mudou,setMudou]=useState(false);
  const [stage,setStage]=useState(''),[error,setError]=useState('');
  const coverUrl=useProfileMedia(value.cover_path ? `storage:${value.cover_path}` : null,'cover');
  const avatarUrl=value.avatar_path ? `storage:${value.avatar_path}` : value.legacy_avatar_url || `emoji:${value.emoji}:${value.gradient_index}`;
  const marcar=()=>setMudou(true);


  /** Escolhe outra imagem; verdade se escolheu. */
  const select=async(kind:ProfileMediaKind):Promise<boolean>=>{
    try {
      setError('');
      const image=await pickProfileImage();
      if(!image)return false;
      if(kind==='avatar'){setAvatar(image);setAvatarX(0.5);setAvatarY(0.5);setAvatarZoom(ZOOM_MINIMO);}
      else {setCover(image);setCoverX(0.5);setCoverY(0.5);setCoverZoom(ZOOM_MINIMO);}
      marcar();
      return true;
    }
    catch(err:any){setError(err.message || "Couldn't open that image.");return false;}
  };
  const remover=(kind:ProfileMediaKind)=>{
    if(kind==='cover'){setCover(null);setValue(v=>({...v,cover_path:null}));}
    else {setAvatar(null);setValue(v=>({...v,avatar_path:null,legacy_avatar_url:null}));}
    marcar();
  };
  const temCapa=!!cover||!!value.cover_path, temFoto=!!avatar||!!value.avatar_path;

  const tetoDaCapa=cover?zoomMaximo(cover.width,cover.height,RACIO_DA_CAPA,LARGURA_DA_CAPA):ZOOM_MINIMO;
  const tetoDoAvatar=avatar?zoomMaximo(avatar.width,avatar.height,RACIO_DO_AVATAR,LARGURA_DO_AVATAR):ZOOM_MINIMO;

  // --- a música do momento: escolhida entre as guardadas
  const [aEscolher,setAEscolher]=useState(false),[query,setQuery]=useState('');
  const [tracks,setTracks]=useState<Track[]>([]),[aCarregar,setACarregar]=useState(false),[erroDasMusicas,setErroDasMusicas]=useState('');
  useEffect(()=>{
    if(!aEscolher)return;
    let ativo=true;setACarregar(true);setErroDasMusicas('');
    lerFaixas(getLibrary).then(t=>{if(ativo)setTracks(t);}).catch(()=>{if(ativo)setErroDasMusicas("Couldn't load your songs. Close and try again.");}).finally(()=>{if(ativo)setACarregar(false);});
    return()=>{ativo=false;};
  },[aEscolher]);
  const encontradas=useMemo(()=>{
    const procura=query.trim().toLowerCase();
    return tracks.filter(t=>t.id&&`${t.title} ${displayArtist(t)}`.toLowerCase().includes(procura));
  },[tracks,query]);


  // --- os destaques e o que aparece no perfil
  const porId=new Map(playlists.map(p=>[p.id,p]));
  const destacadas=(featured?.playlistIds??[]).filter(id=>porId.has(id)&&visiveis[id]);
  const candidatas=playlists.filter(p=>visiveis[p.id]&&!destacadas.includes(p.id));
  const mudarDestaques=(ids:string[])=>{if(featured){setFeatured({...featured,playlistIds:ids});marcar();}};
  // Os números do perfil para quem não é amigo (10/11). Gravava-se logo, como um
  // interruptor das Definições, e por isso o Save não acendia e o Cancel não o
  // desfazia (1/12, o feedback de um amigo: "não dá para dar save"). Agora é um
  // campo do formulário como os outros: acende o Save e grava com ele.
  // Sem a migração (perfil-limitado.sql) o servidor não diz nada e a linha não aparece.
  const [numerosPublicos,setNumerosPublicos]=useState<boolean|null>(profile.statsPublic??null);
  // Esconder os números tira também de Everyone (26/12): o servidor faz o mesmo (`leaderboard.sql`).
  const alternarNumeros=(v:boolean)=>{setNumerosPublicos(v);if(!v)setLeaderboard(l=>l&&{...l,todos:false});marcar();};
  // Quem vê a pessoa na leaderboard (25/12): os amigos e toda a gente, os dois ligados de
  // origem (26/12). Um pedido por cada vez que o editor abre; sem o SQL corrido, não há linhas.
  const [leaderboard,setLeaderboard]=useState<EscolhaNaLeaderboard|null>(null),[leaderboardGravada,setLeaderboardGravada]=useState<EscolhaNaLeaderboard|null>(null);
  useEffect(()=>{
    let vivo=true;
    void escolhaNaLeaderboard().then(r=>{if(vivo&&r){setLeaderboard(r);setLeaderboardGravada(r);}}).catch(()=>{});
    return()=>{vivo=false;};
  },[]);
  const alternarLeaderboard=(qual:keyof EscolhaNaLeaderboard,v:boolean)=>{setLeaderboard(l=>l&&{...l,[qual]:v});marcar();};
  const alternarVisivel=(id:string,v:boolean)=>{
    setVisiveis(x=>({...x,[id]:v}));
    // Uma que deixa de aparecer deixa também de estar em destaque.
    if(!v&&featured?.playlistIds.includes(id))setFeatured({...featured,playlistIds:featured.playlistIds.filter(x=>x!==id)});
    marcar();
  };

  const save=async()=>{
    if(stage)return;
    const uploaded:{kind:ProfileMediaKind;path:string}[]=[];
    let saving=false;
    try {
      setError('');setStage('Preparing images…');
      const next={...value};
      for(const kind of ['avatar','cover'] as const){
        const image=kind==='avatar'?avatar:cover;if(!image)continue;
        // A que já lá estava só se grava outra vez se a mexeram.
        if(image.gravada&&(kind==='avatar'?parada(avatarX,avatarY,avatarZoom):parada(coverX,coverY,coverZoom)))continue;
        const bytes=await prepareProfileImage(
          image,kind,
          kind==='avatar'?avatarY:coverY,
          kind==='avatar'?avatarX:coverX,
          kind==='avatar'?avatarZoom:coverZoom,
        );
        const path=`${profile.profile.id}/${kind}/${Crypto.randomUUID()}.jpg`;
        setStage(kind==='avatar'?'Uploading photo…':'Uploading cover…');
        const {error:failure}=await supabase.storage.from(mediaBucket(kind)).upload(path,bytes,{contentType:'image/jpeg',upsert:false});
        if(failure)throw failure;
        uploaded.push({kind,path});
        if(kind==='avatar'){next.avatar_path=path;next.legacy_avatar_url=null;}else {next.cover_path=path;next.cover_position=0.5;}
      }
      setStage('Saving…');
      // O que aparece no perfil primeiro: um destaque só pode ser de uma
      // playlist visível, e o servidor confere.
      for(const p of playlists){
        const v=!!visiveis[p.id];
        if(v!==!!p.visibleOnProfile)await setPlaylistVisibility(p.id,v);
      }
      saving=true;
      // Destaques desconhecidos (não carregaram) não se substituem por uma
      // lista vazia: a RPC antiga altera só a aparência.
      await saveProfileEdits(next,name,username,featured?{...featured,playlistIds:destacadas}:null);
      // Quem vê os números (o interruptor da privacidade), só se mudou.
      if(numerosPublicos!==null&&numerosPublicos!==(profile.statsPublic??null)){
        try{await definirEstatisticasPublicas(numerosPublicos);}
        catch{throw new Error("Couldn't change who sees your stats. Please try again.");}
      }
      if(leaderboard&&leaderboardGravada&&(leaderboard.amigos!==leaderboardGravada.amigos||leaderboard.todos!==leaderboardGravada.todos)){
        try{await escolhaNaLeaderboard(leaderboard);setLeaderboardGravada(leaderboard);}
        catch{throw new Error("Couldn't change who sees you on the leaderboard. Please try again.");}
      }
      useSocial.setState(st=>({profileVersion:st.profileVersion+1}));
      const previous=appearanceOf(profile);
      // Só se apagam os ficheiros antigos depois de a referência nova estar gravada.
      for(const kind of ['avatar','cover'] as const){
        const old=kind==='avatar'?previous.avatar_path:previous.cover_path;
        const current=kind==='avatar'?next.avatar_path:next.cover_path;
        if(old && old!==current) void removeProfileMedia(kind,[old]).catch(err=>console.warn('Limpeza de imagem antiga:',err));
      }
      onSaved();onClose();
    } catch(err:any){
      // Uma resposta perdida pode esconder uma gravação concluída: aí os
      // uploads ficam, para não se apagar a imagem que o perfil já usa.
      if(!saving)for(const file of uploaded) await removeProfileMedia(file.kind,[file.path]).catch(()=>{});
      setError(err.message || "Couldn't save. You can try again.");
    } finally {setStage('');}
  };

  return {
    featured,setFeatured,value,setValue,name,setName,username,avatar,setAvatar,cover,setCover,
    avatarX,setAvatarX,avatarY,setAvatarY,coverX,setCoverX,coverY,setCoverY,avatarZoom,setAvatarZoom,coverZoom,setCoverZoom,
    visiveis,stage,error,setError,coverUrl,avatarUrl,marcar,select,remover,temCapa,temFoto,tetoDaCapa,tetoDoAvatar,
    aEscolher,setAEscolher,query,setQuery,aCarregar,erroDasMusicas,encontradas,
    porId,destacadas,candidatas,mudarDestaques,numerosPublicos,alternarNumeros,alternarVisivel,leaderboard,alternarLeaderboard,
    save,podeGuardar:mudou&&!stage&&name.trim().length>=2,
  };
}

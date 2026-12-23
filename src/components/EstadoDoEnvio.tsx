import React,{useEffect,useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import type {EstadoDoEnvio as Estado} from '../lib/porEnviar';
import {Revelar} from './Revelar';
import {colors} from './socialTokens';
import {socialStyles as s} from './socialUI';

/** Só ao fim deste tempo se diz que está a seguir: quase todas chegam antes, e uma linha que pisca é pior do que nenhuma. */
const DEMORA_MS=1200;

/** Por baixo de uma mensagem minha que ainda não chegou (23/12): a demorar, ou que não seguiu. */
export function EstadoDoEnvio({estado,aoTentar,aoApagar}:{estado:Estado;aoTentar:()=>void;aoApagar:()=>void}) {
  const [demora,setDemora]=useState(false);
  useEffect(()=>{
    setDemora(false);
    if(estado!=='a-enviar')return;
    const t=setTimeout(()=>setDemora(true),DEMORA_MS);
    return()=>clearTimeout(t);
  },[estado]);
  const falhou=estado==='falhou';
  const botao=(rotulo:string,leitura:string,cor:string,onPress:()=>void)=><Pressable accessibilityRole="button" accessibilityLabel={leitura} onPress={onPress}
    style={({pressed}:any)=>[{minHeight:44,justifyContent:'center',paddingHorizontal:8},pressed&&{opacity:0.7}]}>
    <Text style={{fontSize:13,lineHeight:18,fontWeight:'600',color:cor}}>{rotulo}</Text></Pressable>;
  return <Revelar aberto={falhou||demora}>{()=>falhou
    ?<View style={{flexDirection:'row',alignItems:'center',justifyContent:'flex-end',alignSelf:'flex-end'}}>
      <Text accessibilityRole="alert" style={{fontSize:13,lineHeight:18,color:colors.danger}}>Not sent</Text>
      {botao('Try again','Message not sent. Try again',colors.text,aoTentar)}
      {botao('Delete','Delete the message that was not sent',colors.textSecondary,aoApagar)}
    </View>
    :<Text style={[s.muted,{fontSize:12,lineHeight:16,alignSelf:'flex-end',paddingTop:4}]}>Sending…</Text>}</Revelar>;
}

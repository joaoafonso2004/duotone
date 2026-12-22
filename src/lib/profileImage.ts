import * as Picker from 'expo-image-picker';
import * as Manipulator from 'expo-image-manipulator';
import type { SharedRef } from 'expo-modules-core/types';
import { File } from 'expo-file-system';
import type { ProfileMediaKind } from './profileMedia';
import { imageCrop, LARGURA_DA_CAPA, LARGURA_DO_AVATAR, RACIO_DA_CAPA, RACIO_DO_AVATAR } from './profileImageCrop';

export interface SelectedProfileImage { uri:string; width:number; height:number;
  /** A que já estava no perfil (iPhone, 22/12): recorta-se a que o expo-image tem carregada, sem a descarregar outra vez. */
  gravada?:SharedRef<'image'> }
export async function pickProfileImage():Promise<SelectedProfileImage|null> {
  const result=await Picker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:false,quality:1});
  if(result.canceled) return null;
  const image=result.assets[0];
  if(image.mimeType&&!/^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(image.mimeType))throw new Error('Pick a JPEG, PNG, WebP or HEIC photo.');
  if((image.fileSize ?? 0)>15*1024*1024) throw new Error('Pick an image up to 15 MB.');
  if(image.width*image.height>50000000)throw new Error('Pick a photo up to 50 megapixels.');
  return {uri:image.uri,width:image.width,height:image.height};
}
/** A fotografia inteira, só mais pequena (22/12, a foto de um artista): o recorte é de quem a mostra, que não tem a mesma forma no PC e no iPhone. */
export async function prepararImagemInteira(image:SelectedProfileImage):Promise<ArrayBuffer> {
  const lado=image.width>=image.height?{width:Math.min(LARGURA_DA_CAPA,image.width)}:{height:Math.min(LARGURA_DA_CAPA,image.height)};
  return lerEApagar((await Manipulator.manipulateAsync(image.uri,[{resize:lado}],{compress:0.82,format:Manipulator.SaveFormat.JPEG})).uri);
}
async function lerEApagar(uri:string):Promise<ArrayBuffer> {
  const file=new File(uri);
  try {
    const bytes=await file.arrayBuffer();
    if(bytes.byteLength>2097152) throw new Error('The image is still too large. Pick a smaller one.');
    return bytes;
  } finally { if(file.exists) file.delete(); }
}
export async function prepareProfileImage(image:SelectedProfileImage,kind:ProfileMediaKind,y=0.5,x=0.5,zoom=1):Promise<ArrayBuffer> {
  const crop=imageCrop(image.width,image.height,kind==='avatar'?RACIO_DO_AVATAR:RACIO_DA_CAPA,x,y,zoom);
  const largura=kind==='avatar'?LARGURA_DO_AVATAR:LARGURA_DA_CAPA, saida={compress:0.82,format:Manipulator.SaveFormat.JPEG};
  const result=image.gravada
    ? await (await Manipulator.ImageManipulator.manipulate(image.gravada).crop(crop).resize({width:largura}).renderAsync()).saveAsync(saida)
    : await Manipulator.manipulateAsync(image.uri,[{crop},{resize:{width:largura}}],saida);
  return lerEApagar(result.uri);
}

import {Leaf} from 'lucide-react';
import {teaPalette} from '../lib/tea-palette';
export function TeaIcon({teaType,size=19,large=false,className=''}:{teaType:string;size?:number;large?:boolean;className?:string}){
 return <span aria-hidden="true" className={`tea-icon ${large?'large':''} ${className}`} style={teaPalette(teaType)}><Leaf size={size}/></span>;
}

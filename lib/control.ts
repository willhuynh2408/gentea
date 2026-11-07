import type {Database} from './storage';
﻿import type {User} from './types';
import {ApiError,getLot,statement} from './server';

/** One atomic, append-only event; database triggers authorize and revoke release. */
export async function startControl(db:Database,u:User,lotId:string){
 await getLot(db,u,lotId);
 const id=crypto.randomUUID();
 try{
  await statement(db,'INSERT INTO qc_start_events(id,organization_id,lot_id,actor_id) VALUES (?,?,?,?)',id,u.organization_id,lotId,u.id).run();
 }catch(error){
  const message=String(error);
  if(/ROLE_CONTROL/.test(message))throw new ApiError(403,'Ch\u1ec9 Admin ho\u1eb7c QC \u0111ang ho\u1ea1t \u0111\u1ed9ng \u0111\u01b0\u1ee3c b\u1eaft \u0111\u1ea7u ki\u1ec3m so\u00e1t.');
  if(/CONTROL_LOT_NOT_FOUND/.test(message))throw new ApiError(404,'Kh\u00f4ng t\u00ecm th\u1ea5y l\u00f4 tr\u00e0 trong t\u1ed5 ch\u1ee9c c\u1ee7a b\u1ea1n.');
  if(/CONTROL_PENDING|LOT_ARCHIVED/.test(message))throw new ApiError(409,'L\u00f4 \u0111ang \u0111\u01b0\u1ee3c ki\u1ec3m so\u00e1t ho\u1eb7c \u0111\u00e3 l\u01b0u tr\u1eef. Vui l\u00f2ng t\u1ea3i l\u1ea1i d\u1eef li\u1ec7u.');
  throw error;
 }
 return {id,lot_id:lotId,qc_status:'PENDING' as const};
}

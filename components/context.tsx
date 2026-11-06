'use client';
import {createContext,useContext} from 'react';
import type {AppData} from '../lib/types';
export type AppContextValue={data:AppData;busy:boolean;refresh:()=>Promise<void>;perform:<T=Record<string,unknown>>(path:string,body?:unknown,success?:string,method?:string)=>Promise<T|null>;toast:(message:string,error?:boolean)=>void};
export const AppContext=createContext<AppContextValue|null>(null);
export function useApp(){const value=useContext(AppContext);if(!value)throw new Error('Application context unavailable');return value;}

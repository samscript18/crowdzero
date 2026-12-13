import {notFound} from 'next/navigation';
import {analyze} from '@/lib/service';
import {emptyRaw,type Analysis,type Window} from '@/lib/types';
import Dashboard from '@/components/dashboard';
export const dynamic='force-dynamic';
export default async function Page({params,searchParams}:{params:Promise<{route?:string[]}>;searchParams:Promise<{window?:string}>}){const {route=[]}=await params,q=await searchParams;const page=route[0]??'overview';if(!['overview','traders','consensus','exposure','proof','reports','methodology','integrations','settings'].includes(page)||route.length>2)notFound();const window=(['1D','7D','30D'].includes(q.window??'')?q.window:'7D') as Window;let analysis:Analysis,error:string|undefined;try{analysis=await analyze(window)}catch(e){error=e instanceof Error?e.message:'Unable to read data';analysis={raw:emptyRaw(),window,reputations:[],consensus:[],exposure:[],correlations:[],findings:[],proof:[],calibration:[],alerts:[],snapshots:[]}}return <Dashboard analysis={analysis} page={page} detail={route[1]?decodeURIComponent(route[1]):undefined} error={error}/>}

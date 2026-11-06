import {verifyProduction} from './hosted.integration.mjs';

try{
 const result=await verifyProduction({baseURL:process.env.TEST_BASE_URL??'http://127.0.0.1:5173'});
 console.log(JSON.stringify(result));
}catch(error){
 console.error(error instanceof Error?error.message:'Production verification failed.');
 process.exitCode=1;
}

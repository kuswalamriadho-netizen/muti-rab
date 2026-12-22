import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function gagal(status:number,pesan:string){return NextResponse.json({pesan},{status,headers:{"Cache-Control":"no-store"}})}
function kuat(s:unknown):s is string{return typeof s==="string"&&s.length>=8&&s.length<=72&&/[a-z]/.test(s)&&/[A-Z]/.test(s)&&/\d/.test(s)}
export async function POST(request:Request){
 if(!(request.headers.get("content-type")??"").includes("application/json"))return gagal(415,"Permintaan harus berformat JSON.");
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const publishable=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 const secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!publishable||!secret)return gagal(501,"Kunci server belum dipasang. Hubungi Admin.");
 const token=request.headers.get("authorization")?.replace(/^Bearer\s+/i,"");
 if(!token)return gagal(401,"Sesi login tidak ditemukan. Masuk lagi.");
 const mentah=await request.text();
 if(mentah.length>4096)return gagal(413,"Permintaan terlalu besar.");
 let isi:Record<string,unknown>;
 try{isi=JSON.parse(mentah) as Record<string,unknown>}catch{return gagal(400,"Permintaan tidak terbaca.")}
 if(!kuat(isi.kataSandiBaru))return gagal(400,"Kata sandi minimal 8 karakter dan wajib memuat huruf kecil, huruf besar, dan angka.");
 if(typeof isi.kataSandiLama!=="string"||!isi.kataSandiLama)return gagal(400,"Kata sandi lama wajib diisi.");
 if(isi.kataSandiLama===isi.kataSandiBaru)return gagal(400,"Kata sandi baru tidak boleh sama dengan kata sandi lama.");
 const pemanggil=createClient(url,publishable,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{autoRefreshToken:false,persistSession:false}});
 const {data:auth,error:errorAuth}=await pemanggil.auth.getUser(token);
 if(errorAuth||!auth.user?.email)return gagal(401,"Sesi login sudah berakhir. Masuk lagi.");
 const admin=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false}});
 const {data:profil,error:errorProfil}=await admin.from("pengguna")
  .select("id_pengguna,username,role,is_aktif,sesi_berlaku_sejak")
  .eq("auth_user_id",auth.user.id).maybeSingle();
 if(errorProfil||!profil||!profil.is_aktif)return gagal(403,"Akun tidak aktif atau profil belum terhubung.");
 // Re-autentikasi kata sandi lama pada klien terpisah.
 const reauth=createClient(url,publishable,{auth:{autoRefreshToken:false,persistSession:false}});
 const {error:errorLama}=await reauth.auth.signInWithPassword({email:auth.user.email,password:isi.kataSandiLama});
 if(errorLama)return gagal(403,"Kata sandi lama salah.");
 const {error:errorUbah}=await admin.auth.admin.updateUserById(auth.user.id,{password:isi.kataSandiBaru});
 if(errorUbah)return gagal(502,"Kata sandi gagal diganti. Coba lagi.");
 const {data:berubah,error:errorTandai}=await admin.from("pengguna")
  .update({wajib_ganti_sandi:false,sesi_berlaku_sejak:new Date().toISOString()})
  .eq("id_pengguna",profil.id_pengguna).select("id_pengguna");
 if(errorTandai||!berubah?.length)return gagal(502,"Kata sandi sudah diganti, tetapi statusnya gagal dicatat. Hubungi Admin sebelum masuk lagi.");
 const {error:errorAudit}=await admin.from("audit_pengguna").insert({
  id_pelaku:profil.id_pengguna,aksi:"ganti_kata_sandi_sendiri",
  id_target:profil.id_pengguna,rincian:{username:profil.username}});
 if(errorAudit)return gagal(502,"Kata sandi sudah diganti, tetapi audit gagal dicatat. Hubungi Admin.");
 const {error:errorCabut}=await admin.rpc("cabut_sesi_pengguna",{p_auth_user_id:auth.user.id});
 if(errorCabut)return gagal(502,"Kata sandi sudah diganti, tetapi sesi lama gagal dicabut. Jalankan SQL 26 lalu keluar dari semua perangkat.");
 return NextResponse.json({pesan:"Kata sandi berhasil diganti. Masuk lagi dengan kata sandi baru."},{headers:{"Cache-Control":"no-store"}});
}

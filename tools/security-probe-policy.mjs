export function isUnexpectedSecurityProbeSuccess(status){
  const code=Number(status);
  return Number.isFinite(code)&&code>=200&&code<300;
}
export function isSecurityProbeFailure(result){
  const code=Number(result?.status||0);
  return !Number.isFinite(code)||code===0||code>=500||isUnexpectedSecurityProbeSuccess(code);
}

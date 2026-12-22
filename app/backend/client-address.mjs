import ipaddr from 'ipaddr.js';

// Trust forwarded addresses only from explicitly configured proxy networks.
export function clientAddressResolver(config=''){
  const networks=config.split(',').map(x=>x.trim()).filter(Boolean).map(value=>{
    try{
      const cidr=value.includes('/')?value:value+(ipaddr.parse(value).kind()==='ipv4'?'/32':'/128');
      return ipaddr.parseCIDR(cidr);
    }catch{throw Error('Invalid TRUSTED_PROXIES address or CIDR');}
  });
  const parse=value=>{
    try{
      const ip=ipaddr.parse(value);
      return ip.kind()==='ipv6'&&ip.isIPv4MappedAddress()?ip.toIPv4Address():ip;
    }catch{return null;}
  };
  return req=>{
    const peer=parse(req.socket.remoteAddress||'');
    if(!peer)return 'unknown';
    const trusted=networks.some(([network,bits])=>network.kind()===peer.kind()&&peer.match(network,bits));
    // The trusted proxy must overwrite this header with a single client address.
    const header=req.headers['x-real-ip'];
    const client=trusted&&typeof header==='string'?parse(header.trim()):null;
    return (client||peer).toString();
  };
}

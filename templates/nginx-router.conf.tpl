# ═════════════════════════════════════════════════════════════════════════════
#  🔥 ALYAN WEBPANEL — Edge Router & Real-IP Multiplexer (Nginx)
# ═════════════════════════════════════════════════════════════════════════════
geo $proxy_protocol_addr $is_cf_proxy {
    default 0;
    127.0.0.1/32 1;
    173.245.48.0/20 1;
    103.21.244.0/22 1;
    103.22.200.0/22 1;
    103.31.4.0/22 1;
    141.101.64.0/18 1;
    108.162.192.0/18 1;
    190.93.240.0/20 1;
    188.114.96.0/20 1;
    197.234.240.0/22 1;
    198.41.128.0/17 1;
    162.158.0.0/15 1;
    104.16.0.0/13 1;
    104.24.0.0/14 1;
    172.64.0.0/13 1;
    131.0.72.0/22 1;
    2400:cb00::/32 1;
    2606:4700::/32 1;
    2803:f800::/32 1;
    2405:b500::/32 1;
    2405:8100::/32 1;
    2a06:98c0::/29 1;
    2c0f:f248::/32 1;
}

map "$is_cf_proxy:$http_cf_connecting_ip" $client_real_ip {
    ~^1:(.+)$ $1;
    default $proxy_protocol_addr;
}

server {
    listen 127.0.0.1:8880 proxy_protocol backlog=4096;
    listen 127.0.0.1:8884 backlog=4096;
    server_name {{DOMAIN}} _;

    tcp_nodelay on;
    tcp_nopush off;
    access_log off;
    reset_timedout_connection on;

    set_real_ip_from 127.0.0.1;
    real_ip_header proxy_protocol;

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/alyan-acme;
        default_type "text/plain";
    }

    # ─── Public Port-Less Client Subscription Portal (/sub/<token>) ──────────
    location ^~ /sub/ {
        proxy_pass http://127.0.0.1:7700;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $client_real_ip;
        proxy_set_header X-Forwarded-For $client_real_ip;
        proxy_set_header X-Forwarded-Proto https;
        proxy_read_timeout 30s;
    }

    # ─── Internal Geo-Ban Pre-Check Gate (In-RAM 0.2ms, Zero Reload) ─────────
    location = /_alyan_geo_ban {
        internal;
        proxy_pass http://127.0.0.1:5669/geo-check;
        proxy_pass_request_body off;
        proxy_set_header Content-Length "";
        proxy_set_header X-Real-IP $client_real_ip;
        proxy_connect_timeout 1s;
        proxy_read_timeout 1s;
    }

    # ─── Xray VLESS WebSocket ────────────────────────────────────────────────
    location /alyan-vless {
        auth_request /_alyan_geo_ban;
        proxy_pass http://127.0.0.1:20101;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $client_real_ip;
        proxy_set_header X-Forwarded-For $client_real_ip;
        proxy_set_header CF-Connecting-IP $client_real_ip;
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
        proxy_buffering off;
        proxy_ignore_client_abort off;
    }

    # ─── Xray VMess WebSocket ────────────────────────────────────────────────
    location /alyan-vmess {
        auth_request /_alyan_geo_ban;
        proxy_pass http://127.0.0.1:20102;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $client_real_ip;
        proxy_set_header X-Forwarded-For $client_real_ip;
        proxy_set_header CF-Connecting-IP $client_real_ip;
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
        proxy_buffering off;
        proxy_ignore_client_abort off;
    }

    # ─── Xray Trojan WebSocket ───────────────────────────────────────────────
    location /alyan-trojan {
        auth_request /_alyan_geo_ban;
        proxy_pass http://127.0.0.1:20103;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $client_real_ip;
        proxy_set_header X-Forwarded-For $client_real_ip;
        proxy_set_header CF-Connecting-IP $client_real_ip;
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
        proxy_buffering off;
        proxy_ignore_client_abort off;
    }

    # ─── Xray VLESS XHTTP ────────────────────────────────────────────────────
    location /alyan-xhttp {
        auth_request /_alyan_geo_ban;
        proxy_pass http://127.0.0.1:20104;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $client_real_ip;
        proxy_set_header X-Forwarded-For $client_real_ip;
        proxy_set_header CF-Connecting-IP $client_real_ip;
        proxy_buffering off;
        proxy_request_buffering off;
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
    }

    # ─── Xray VLESS gRPC ─────────────────────────────────────────────────────
    location /alyan-vless-grpc {
        auth_request /_alyan_geo_ban;
        grpc_pass grpc://127.0.0.1:20005;
        grpc_set_header X-Real-IP $client_real_ip;
        grpc_set_header X-Forwarded-For $client_real_ip;
        grpc_set_header CF-Connecting-IP $client_real_ip;
        grpc_read_timeout 86400s;
        grpc_send_timeout 86400s;
    }

    location / {
        default_type text/html;
        return 200 '<!DOCTYPE html><html><head><title>{{DOMAIN}}</title></head><body style="background:#050507;color:#f5f2ee;font-family:sans-serif;display:grid;place-items:center;height:100vh;margin:0"><div><h2 style="letter-spacing:.16em">🔥 ALYAN EDGE NODE ONLINE</h2></div></body></html>';
    }
}

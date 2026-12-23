fx_version 'cerulean'
game 'gta5'
lua54 'yes'

dependency 'my_database'

shared_scripts {
    '@mylib/init.lua',
    'config/sv_config.lua',
}

client_scripts {
    'client/Main.lua',
    'client/hud.lua',
}

server_script 'server/main.lua'

ui_page 'web/index.html'

files {
    'web/img/*.png',
}

-- v56 (Vaido prašymu): prekių ženkliukai („Naujiena“ / „New“) nuimami visoms prekėms - ir lietuviškai, ir angliškame vertime
update products set badge = null where badge is not null;
update products set i18n = i18n #- '{en,badge}' where i18n -> 'en' ? 'badge';

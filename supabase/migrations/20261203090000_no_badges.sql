-- v56 (Vaido prašymu): prekių ženkliukai („Naujiena“ ir kt.) nuimami visoms prekėms
update products set badge = null where badge is not null;

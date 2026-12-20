-- Befintliga rader förblir utan sammanhang. RLS och kontots kaskadradering gäller samma rad.
alter table public.period_summary_reflections
	add column ai_summary text check (char_length(btrim(ai_summary)) between 1 and 3200),
	add column ai_question text check (char_length(btrim(ai_question)) between 1 and 240),
	add constraint reflection_question_needs_summary check (ai_summary is not null or ai_question is null);

-- Efter skapandet får sammanhanget bara tas bort i sin helhet.
create function private.allow_reflection_context_removal() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
	if (new.ai_summary is not null or new.ai_question is not null)
		and (new.ai_summary, new.ai_question) is distinct from (old.ai_summary, old.ai_question) then
		raise exception 'Invalid context change' using errcode = '42501';
	end if;
	return new;
end $$;

revoke all on function private.allow_reflection_context_removal() from public, anon, authenticated;
create trigger reflection_context_removal_only
	before update of ai_summary, ai_question on public.period_summary_reflections
	for each row execute function private.allow_reflection_context_removal();

grant update(ai_summary, ai_question) on public.period_summary_reflections to authenticated;

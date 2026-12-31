-- Reuse the shared draft, access policies and optimistic revision check per card.
-- Reject old editors submitting all the cards as one draft.
alter table public.page_drafts
  drop constraint page_drafts_section_check,
  add constraint page_drafts_section_check check (
    (section = 'support' and changes - array['1.1','2.1'] = '{}'::jsonb)
    or section in (
      'home','practice','bio','approach','first','faq','booking',
      'individualna-psihoterapija','parovi','porodica','adolescenti',
      'profesionalna-orijentacija','savjetovanje','kompanije','anksioznost','depresija',
      'support-01','support-02','support-03','support-04','support-05','support-06','support-07'
    )
  );

-- The original "support" row now holds only the section heading and intro.
-- Fail safely if an older editor has saved any card text since preflight.
do $$
begin
  if exists (
    select 1 from public.page_content
    where section = 'support' and changes - array['1.1','2.1'] <> '{}'::jsonb
  ) then
    raise exception 'Split existing support card content before enabling individual cards';
  end if;
end;
$$;

notify pgrst, 'reload schema';

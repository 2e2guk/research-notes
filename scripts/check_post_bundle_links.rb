#!/usr/bin/env ruby
# frozen_string_literal: true

# Run with: bundle exec ruby scripts/check_post_bundle_links.rb
# All sample posts and build output live in a temporary directory.
require "fileutils"
require "tmpdir"
require "jekyll"
require_relative "../_plugins/post_bundle_assets"

def check(condition, message)
  raise message unless condition
end

def put(root, relative, contents)
  path = File.join(root, relative)
  FileUtils.mkdir_p(File.dirname(path))
  File.binwrite(path, contents)
end

repository = File.expand_path("..", __dir__)
bundle = "2001-01-01-relative-links"
body = <<~'MARKDOWN'
  ---
  layout: post
  title: Relative links
  published: true
  ---
  ![Relative image](images/diagram.svg)

  ![Dot image](./images/diagram.svg?version=1#detail)

  ![Unicode image](images/%EA%B7%B8%EB%A6%BC%20one.svg)

  [Code](code/example.py?download=1#L1)
  [Attachment](files/note.md)
  [External](https://example.com/images/diagram.svg)
  [Protocol relative](//example.com/images/diagram.svg)
  [Root](/images/diagram.svg)
  [Anchor](#images/diagram.svg)
  [Other](other/diagram.svg)

  {% include post_image.liquid file="diagram.svg" alt="Helper image" caption="Existing helper" %}

  Attached figure.<figure><img src="./images/diagram.svg" alt="CMS figure"><figcaption>Fig. 3 비교</figcaption></figure>

  Layout.<figure class="notes-figure-right" style="width: 63%"><img src="./images/diagram.svg" alt="Right" title="Test"><figcaption></figcaption></figure>

  <figure class="notes-figure-left" style="width: 41%"><a href="https://example.org/"><img src="./images/diagram.svg" alt="Left"></a><figcaption>Fig. 4</figcaption></figure>

  Three images.<figure class="notes-figure-left" style="width: 33.34%"><img src="./images/diagram.svg" alt="One"><figcaption>A</figcaption></figure>

  <figure class="notes-figure-middle" style="width: 33.33%"><a href="/"><img src="./images/diagram.svg" alt="Two"></a><figcaption>B</figcaption></figure>

  <figure class="notes-figure-right" style="width: 33.33%"><img src="./images/diagram.svg" alt="Three"><figcaption>C</figcaption></figure>

  Grouped images.<figure class="notes-figure-left" style="width: 60%" data-notes-caption="group:%EB%B9%84%EA%B5%90%20A%2BB%20%26%20%3Cem%3E%20%22%25%22"><img src="./images/diagram.svg" alt="Four"><figcaption>Hidden caption A</figcaption></figure>

  <figure class="notes-figure-right" style="width: 40%"><a href="/"><img src="./images/diagram.svg" alt="Five"></a><figcaption>Hidden caption B</figcaption></figure>

  Text ![Inline icon](images/diagram.svg) after.

  <figure><img src="./images/diagram.svg" width="42" alt="Sized"></figure>

  ```html
  <img src="images/literal.png">
  ```

  <pre><img src="images/inside-pre.png"></pre>
  <script>const sample = '<img src="images/inside-script.png">';</script>
MARKDOWN

["", "/research-notes", "/research-notes/"].each do |baseurl|
  Dir.mktmpdir("post-bundle-links-") do |temporary|
    source = File.join(temporary, "source")
    destination = File.join(temporary, "output")
    put(source, "_posts/#{bundle}/#{bundle}.md", body)
    put(source, "_posts/2001-01-02-flat.md", "---\ntitle: Flat\nlayout: post\nasset_dir: /assets/posts/fake\n---\n![Flat](images/flat.svg)\n")
    draft = "2001-01-03-unpublished"
    put(source, "_posts/#{draft}/#{draft}.md", body.sub("published: true", "published: false"))
    put(source, "_posts/#{draft}/images/private.svg", "private")
    assets = {
      "images/diagram.svg" => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>',
      "images/그림 one.svg" => "unicode image",
      "code/example.py" => "print('raw file')\n",
      "files/note.md" => "---\ntitle: Raw\n---\n{{ site.title }}\n",
    }
    assets.each { |relative, bytes| put(source, "_posts/#{bundle}/#{relative}", bytes) }
    put(source, "_layouts/post.html", '<!DOCTYPE html><html><head><title>{{ page.title }}</title></head><body>{{ content }}</body></html>')
    put(source, "index.html", "---\n---\n{% for post in site.posts %}{{ post.excerpt }}{% endfor %}")
    put(source, "feed.xml", "---\n---\n<feed>{% for post in site.posts %}<content>{{ post.content | xml_escape }}</content>{% endfor %}</feed>")
    put(source, "_includes/post_image.liquid", File.read(File.join(repository, "_includes/post_image.liquid")))
    theme = Gem::Specification.find_by_name("al_folio_core").full_gem_path
    put(source, "_includes/figure.liquid", File.read(File.join(theme, "_includes/figure.liquid")))

    config = Jekyll.configuration(
      "source" => source, "destination" => destination, "config" => [],
      "plugins" => [], "theme" => nil, "baseurl" => baseurl,
      "permalink" => "/blog/:year/:title/", "quiet" => true,
      "cache_dir" => File.join(temporary, "cache"),
      "exclude" => %w[_posts/**/images/** _posts/**/code/** _posts/**/files/**]
    )
    site = Jekyll::Site.new(config)
    site.process
    check(site.posts.docs.length == 2, "An attachment or unpublished draft became a post")
    post = site.posts.docs.find { |entry| entry.data["title"] == "Relative links" }
    check(post.data["categories"].empty?, "Bundle directory became a category")
    prefix = "#{baseurl.chomp('/')}/assets/posts/#{bundle}"
    html = Nokogiri::HTML5.parse(File.read(post.destination(destination)))
    check(html.at_css("title").text == "Relative links", "Full document layout was damaged")
    expected_images = {
      "Relative image" => "#{prefix}/images/diagram.svg",
      "Dot image" => "#{prefix}/images/diagram.svg?version=1#detail",
      "Unicode image" => "#{prefix}/images/%EA%B7%B8%EB%A6%BC%20one.svg",
      "Helper image" => "#{prefix}/images/diagram.svg",
    }
    expected_images.each do |alt, url|
      check(html.at_css("img[alt='#{alt}']")["src"] == url, "Incorrect image URL for #{alt}")
    end
    image = html.at_css("img[alt='Relative image']")
    check(image["class"].split.include?("img-fluid"), "CMS image is not responsive")
    check(image["data-zoomable"] == "true", "CMS image is missing theme zoom support")
    check(image.classes.include?("post-figure-image"), "Plain image does not share the article width")
    check(html.at_css("img[alt='CMS figure']").classes.include?("post-figure-image"), "Captioned image does not share the article width")
    check(!html.at_css("img[alt='Inline icon']").classes.include?("post-figure-image"), "Inline icon was enlarged")
    check(!html.at_css("img[alt='Sized']").classes.include?("post-figure-image"), "Explicit image width was overridden")
    right = html.at_css("figure.notes-figure-right")
    left = html.at_css("figure.notes-figure-left")
    check(right&.[]("style") == "width: 63%" && right.at_css("img")["title"] == "Test", "Image layout or title was lost")
    check(left&.[]("style") == "width: 41%" && left.at_css("figcaption")&.text == "Fig. 4", "Linked figure lost its layout or caption")
    check(left.at_css("a > img")["src"] == "#{prefix}/images/diagram.svg", "Linked figure lost its image")
    row = html.at_css(".notes-figure-row")
    check(row && row["style"] == "--notes-gaps: 2", "Three-column row missing or incorrect gutter count")
    check(row.css("img").map { |img| img["alt"] } == %w[One Two Three], "Incorrect column order")
    check(row.css("figcaption").map(&:text) == %w[A B C], "Lost a column caption")
    check(row.at_css("a > img")["src"] == "#{prefix}/images/diagram.svg", "Linked middle image was lost")
    group = html.at_css("figure.notes-figure-group")
    check(group && group.css("figcaption").length == 1, "Expected one caption for the whole row")
    shared = group.at_css(".notes-figure-row + figcaption.notes-group-caption")
    check(shared&.text == '비교 A+B & <em> "%"' && shared.element_children.empty?, "Group caption lost plain text")
    check(group.at_css("a > img")["src"] == "#{prefix}/images/diagram.svg", "Group caption broke linked image")
    check(!html.at_css("[data-notes-caption]") && !html.text.include?("Hidden caption"), "Inactive captions leaked into HTML")
    expected_links = {
      "Code" => "#{prefix}/code/example.py?download=1#L1",
      "Attachment" => "#{prefix}/files/note.md",
      "External" => "https://example.com/images/diagram.svg",
      "Protocol relative" => "//example.com/images/diagram.svg",
      "Root" => "/images/diagram.svg", "Anchor" => "#images/diagram.svg",
      "Other" => "other/diagram.svg",
    }
    expected_links.each do |label, url|
      check(html.css("a").find { |link| link.text == label }["href"] == url, "Incorrect link URL for #{label}")
    end
    check(html.at_css("pre code").text.include?('src="images/literal.png"'), "Code example was rewritten")
    check(html.at_css("pre img")["src"] == "images/inside-pre.png", "Preformatted HTML was rewritten")
    check(html.at_css("script").text.include?('src="images/inside-script.png"'), "Script contents were rewritten")
    check(html.at_css("figcaption").text == "Existing helper", "Existing helper caption changed")
    check(html.at_css("img[alt='CMS figure'] + figcaption")&.text == "Fig. 3 비교", "CMS caption markup leaked into text")
    index = Nokogiri::HTML5.fragment(File.read(File.join(destination, "index.html")))
    check(index.at_css("img[alt='Relative image']")["src"] == "#{prefix}/images/diagram.svg", "Excerpt image URL was not rewritten")
    feed = Nokogiri::XML(File.read(File.join(destination, "feed.xml")))
    check(feed.css("content").any? { |entry| entry.text.include?("#{prefix}/images/diagram.svg") }, "Feed content URL was not rewritten")
    check(!feed.text.match?(/data-notes-caption|Hidden caption/) && feed.text.include?("notes-group-caption"), "Incorrect feed captions")
    flat = site.posts.docs.find { |entry| entry.data["title"] == "Flat" }
    check(Nokogiri::HTML5.parse(flat.output).at_css("img")["src"] == "images/flat.svg", "Legacy flat post was rewritten")
    check(!File.exist?(File.join(destination, "assets/posts/#{draft}")), "Unpublished draft assets leaked")
    assets.each do |relative, bytes|
      check(File.binread(File.join(destination, "assets/posts/#{bundle}", relative)) == bytes, "Attachment bytes changed: #{relative}")
    end
    check(File.read(File.join(source, "_posts/#{bundle}/#{bundle}.md")) == body, "Source Markdown changed")
  end
end

left = '<figure class="notes-figure-left" style="width: 64%"><img src="images/left.png"><figcaption>Fig. 3</figcaption></figure>'
right = '<figure class="notes-figure-right" style="width: 36%"><img src="images/right.png"><figcaption></figcaption></figure>'
pair = ResearchNotes::PostBundleLinks.rewrite("#{left}<p></p>\n#{right}<p>After</p>", "/assets/posts/example")
row = Nokogiri::HTML5.fragment(pair).at_css(".notes-figure-row")
check(row && row.css("figure").length == 2 && row.text == "Fig. 3", "Adjacent images did not share a row")
middle = '<figure class="notes-figure-middle" style="width: 20%"><img src="images/middle.png"></figure>'
four = left.sub("64%", "24%") + middle + "<!-- gap -->\n" + middle + right
rows = ResearchNotes::PostBundleLinks.rewrite(four + left + right, "/assets/posts/example")
check(Nokogiri::HTML5.fragment(rows).css(".notes-figure-row").map { |r| r.css("figure").length } == [4, 2], "Neighboring rows merged")
check(ResearchNotes::PostBundleLinks.rewrite(rows, "/assets/posts/example") == rows, "Row was nested on a second render")
with_caption = ->(figure, value) { figure.sub("<figure ", %(<figure data-notes-caption="#{value}" )) }
shared = with_caption.call(four, "group:A+B%0AC")
individual = with_caption.call(left, "individual:Backup") + with_caption.call(right, "group:Ignored")
result = ResearchNotes::PostBundleLinks.rewrite(shared + individual, "/assets/posts/example")
html = Nokogiri::HTML5.fragment(result)
check(html.css(".notes-figure-group img").length == 4 && html.at_css(".notes-group-caption").inner_html == "A+B<br>C", "Invalid multi-image caption")
check(html.css(".notes-figure-row").last.text == "Fig. 3" && !html.at_css("[data-notes-caption]"), "Individual captions were overridden")
check(ResearchNotes::PostBundleLinks.rewrite(result, "/assets/posts/example") == result, "Group caption not idempotent")
blank = ResearchNotes::PostBundleLinks.rewrite(with_caption.call(left, "group:") + right, "/assets/posts/example")
check(!blank.include?("figcaption") && !blank.include?("Fig. 3"), "Blank group displayed a caption")
[
  with_caption.call(left, "group:Broken") + "<p>Between</p>" + right,
  with_caption.call(left, "group:%FF") + right,
  with_caption.call(left, "group:%GG") + right,
].each do |invalid|
  output = ResearchNotes::PostBundleLinks.rewrite(invalid, "/assets/posts/example")
  check(output.include?("Fig. 3") && !output.include?("data-notes-caption"), "Invalid row suppressed original caption")
end
literal = "<pre><code>#{shared}</code></pre>"
check(ResearchNotes::PostBundleLinks.rewrite(literal, "/assets/posts/example") == literal, "Literal caption markup changed")
[
  "#{left}<p>Between</p>#{right}", "#{left}Text#{right}", left + right.sub("36%", "50%"), "<pre>#{left}#{right}</pre>",
  "<code>#{four}</code>", four.sub("20%", "20.01%"), four.sub("20%", "20.000%"), four.sub("20%", "bad%"),
  four.sub("<!-- gap -->", "<p>Between</p>"), four.sub("notes-figure-middle", "notes-figure-center"), four.sub(right, "")
].each do |separate|
  rendered = ResearchNotes::PostBundleLinks.rewrite(separate, "/assets/posts/example")
  check(!rendered.include?("notes-figure-row"), "Unrelated images were grouped")
end

linked_figure = '<figure><a href="/"><img src="images/diagram.svg"></a>&lt;figcaption&gt;&lt;em&gt;literal&lt;/em&gt;&lt;/figcaption&gt;</figure>'
rendered = Nokogiri::HTML5.fragment(ResearchNotes::PostBundleLinks.rewrite(linked_figure, "/assets/posts/example"))
check(rendered.at_css("figure > figcaption")&.text == "<em>literal</em>" && !rendered.at_css("em"), "Caption text became markup")

%w[images/../outside.png images/%2e%2e/outside.png code/a/../../outside.py files/%5c..%5coutside.txt images/%00.png].each do |path|
  begin
    ResearchNotes::PostBundleLinks.rewrite(%(<img src="#{path}">), "/assets/posts/example")
    raise "Unsafe relative path was accepted: #{path}"
  rescue Jekyll::Errors::FatalException
    # Expected: malformed paths fail the build instead of becoming public URLs.
  end
end

puts "PASS: bundle images and links, multi-image rows, group captions, baseurl variants, excerpts/feed, legacy helper/posts, raw files, draft exclusion, source preservation, and traversal guards"
